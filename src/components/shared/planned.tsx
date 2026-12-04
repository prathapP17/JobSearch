import Link from "next/link";
import { Construction } from "lucide-react";
import { Badge, Card, CardBody, PageHeader, buttonClass } from "./ui";

/** Honest placeholder: states what is not built yet instead of showing dead buttons. */
export function PlannedFeature({ title, description, phase, items, now }: {
  title: string;
  description: string;
  phase: string;
  items: string[];
  now?: { href: string; label: string }[];
}) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <Card>
        <CardBody className="py-8">
          <div className="flex items-start gap-4">
            <Construction className="mt-0.5 shrink-0 text-muted" size={22} />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-medium">Not built yet</p>
                <Badge tone="warning">{phase}</Badge>
              </div>
              <p className="mt-1 text-sm text-muted">This section has no working functionality yet. It will provide:</p>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
                {items.map((i) => <li key={i}>{i}</li>)}
              </ul>
              {now && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {now.map((n) => <Link key={n.href} href={n.href} className={buttonClass("secondary", "sm")}>{n.label}</Link>)}
                </div>
              )}
            </div>
          </div>
        </CardBody>
      </Card>
    </>
  );
}
