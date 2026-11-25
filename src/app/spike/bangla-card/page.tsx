import { notFound } from "next/navigation";
import BanglaCardSpikeClient from "./bangla-card-client";

export default function BanglaCardSpikePage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <BanglaCardSpikeClient />;
}
