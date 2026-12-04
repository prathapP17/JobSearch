"use client";
import { Printer } from "lucide-react";
import { buttonClass } from "./ui";

export function PrintButton() {
  return <button type="button" onClick={() => window.print()} className={buttonClass("secondary") + " print:hidden"}><Printer size={14} />Print</button>;
}
