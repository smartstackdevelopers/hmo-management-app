import { refreshAll } from "./refresh";

export function revalidatePath(_path?: string, _type?: "page" | "layout"): void {
  refreshAll();
}

export function revalidateTag(_tag: string): void {
  refreshAll();
}
