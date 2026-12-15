import { PageHeader } from "../components/ui";
import { useTitle } from "../lib/router";

export function NotFound({ what = "page" }: { what?: string }) {
  useTitle("Not found");
  return (
    <PageHeader title="Nothing here">
      <p>
        No {what} matches this address. Search above, or <a href="#/">start from the home page</a>.
      </p>
    </PageHeader>
  );
}
