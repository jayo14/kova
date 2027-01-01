import { getSearchIndex } from "@/lib/docs";

/** Everything the documentation search looks through. Fetched when search is first opened. */
export const dynamic = "force-static";

export const GET = async () => Response.json(await getSearchIndex());
