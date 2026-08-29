import { exportableConfig } from "@/lib/config-file";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";

/** The current settings, shaped for committing as `vigil.config.json`. */
export async function GET() {
  const store = await getStore();
  const body = JSON.stringify(exportableConfig(store.config), null, 2);

  return new Response(`${body}\n`, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="vigil.config.json"',
    },
  });
}
