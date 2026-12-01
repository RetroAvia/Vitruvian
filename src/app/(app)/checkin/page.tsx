import type { Metadata } from "next"

import { CheckinView } from "@/features/checkin/components/checkin-view"

export const metadata: Metadata = { title: "Check-in e Periodi" }

export default function CheckinPage() {
  return <CheckinView />
}
