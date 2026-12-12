import { Suspense, use, type ComponentType, type ReactNode } from "react";
import { Outlet, ScrollRestoration, useLocation, useParams, useSearchParams, type RouteObject } from "react-router-dom";
import LogoutPage from "@/auth/LogoutPage";
import { RouteBoundary } from "./RouteBoundary";
import { registerRoutePrefetcher } from "./prefetch";

/**
 * File-system routing over src/app (same folder layout the Next app used):
 *   page.tsx -> the route, layout.tsx -> wraps children, (group) -> no URL segment,
 *   [id] -> :id, [...slug] -> *.
 */
type Loader = () => Promise<unknown>;
type PageModule = { default: ComponentType<Record<string, unknown>> };

const pageLoaders = import.meta.glob("../app/**/page.tsx") as Record<string, Loader>;
const layoutLoaders = import.meta.glob("../app/**/layout.tsx") as Record<string, Loader>;

const modules = new Map<Loader, Promise<PageModule>>();
function load(loader: Loader): Promise<PageModule> {
  let entry = modules.get(loader);
  if (!entry) {
    entry = loader() as Promise<PageModule>;
    modules.set(loader, entry);
  }
  return entry;
}

function useRouteProps() {
  const params = useParams();
  const [search] = useSearchParams();
  const searchParams: Record<string, string | string[]> = {};
  for (const key of new Set(search.keys())) {
    const all = search.getAll(key);
    searchParams[key] = all.length > 1 ? all : (all[0] ?? "");
  }
  return { params: Promise.resolve(params), searchParams: Promise.resolve(searchParams) };
}

function PageRoute({ loader }: { loader: Loader }) {
  const Page = use(load(loader)).default;
  const props = useRouteProps();
  return <Page {...props} />;
}

function LayoutRoute({ loader }: { loader: Loader }) {
  const Layout = use(load(loader)).default;
  const props = useRouteProps();
  return (
    <Layout {...props}>
      <Outlet />
    </Layout>
  );
}

type Node = { segment: string; layout?: Loader; page?: Loader; kids: Map<string, Node> };

function newNode(segment: string): Node {
  return { segment, kids: new Map() };
}

function insert(root: Node, file: string, kind: "page" | "layout", loader: Loader) {
  const parts = file.replace("../app/", "").split("/").slice(0, -1);
  let node = root;
  for (const part of parts) {
    let next = node.kids.get(part);
    if (!next) {
      next = newNode(part);
      node.kids.set(part, next);
    }
    node = next;
  }
  node[kind] = loader;
}

function toPath(segment: string): string | undefined {
  if (!segment || /^\(.*\)$/.test(segment)) return undefined;
  if (/^\[\.\.\..+\]$/.test(segment)) return "*";
  const dynamic = /^\[(.+)\]$/.exec(segment);
  return dynamic ? `:${dynamic[1]}` : segment;
}

function toRoute(node: Node): RouteObject {
  const children: RouteObject[] = [];
  if (node.page) children.push({ index: true, element: <PageRoute loader={node.page} /> });
  for (const kid of node.kids.values()) children.push(toRoute(kid));
  const route: RouteObject = { path: toPath(node.segment), children };
  if (node.layout) route.element = <LayoutRoute loader={node.layout} />;
  return route;
}

function buildRoutes(): RouteObject[] {
  const root = newNode("");
  for (const [file, loader] of Object.entries(pageLoaders)) insert(root, file, "page", loader);
  for (const [file, loader] of Object.entries(layoutLoaders)) {
    // The root layout (<html>/<body>) is replaced by index.html and RootShell.
    if (file !== "../app/layout.tsx") insert(root, file, "layout", loader);
  }
  return [toRoute(root), { path: "/auth/logout", element: <LogoutPage /> }];
}

export const appRoutes = buildRoutes();

// Pages (and the layouts above them) that a path needs, for prefetching their code ahead of a click.
type PrefetchEntry = { pattern: RegExp; loaders: Loader[] };
function buildPrefetchIndex(): PrefetchEntry[] {
  const dirOf = (file: string) => file.replace("../app/", "").split("/").slice(0, -1);
  const layouts = Object.entries(layoutLoaders)
    .filter(([file]) => file !== "../app/layout.tsx")
    .map(([file, loader]) => ({ dir: dirOf(file), loader }));
  return Object.entries(pageLoaders).map(([file, loader]) => {
    const dir = dirOf(file);
    const source = dir
      .map(toPath)
      .filter((part): part is string => Boolean(part))
      .map((part) => (part === "*" ? ".+" : part.startsWith(":") ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
      .join("/");
    const ancestors = layouts.filter((l) => l.dir.length <= dir.length && l.dir.every((seg, i) => seg === dir[i])).map((l) => l.loader);
    return { pattern: new RegExp(`^/${source}/?$`), loaders: [...ancestors, loader] };
  });
}

const prefetchIndex = buildPrefetchIndex();
registerRoutePrefetcher((pathname) => {
  const hit = prefetchIndex.find((entry) => entry.pattern.test(pathname));
  hit?.loaders.forEach((loader) => void load(loader).catch(() => undefined));
});

function Fallback(): ReactNode {
  return (
    <div className="flex min-h-[40vh] items-center justify-center" role="status" aria-live="polite">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-brand-100 border-t-brand-600" />
      <span className="sr-only">Loading</span>
    </div>
  );
}

export function RootShell() {
  const location = useLocation();
  return (
    <RouteBoundary key={location.key}>
      <Suspense fallback={<Fallback />}>
        <Outlet />
      </Suspense>
      <ScrollRestoration />
    </RouteBoundary>
  );
}
