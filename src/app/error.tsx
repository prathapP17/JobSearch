"use client";
import { Button, Card, CardBody } from "@/components/shared/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card>
      <CardBody>
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="mt-1 text-sm text-muted">{error.message || "An unexpected error occurred."}</p>
        <Button className="mt-4" onClick={reset}>Try again</Button>
      </CardBody>
    </Card>
  );
}
