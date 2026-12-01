import type { Metadata } from "next"

import { SkincareView } from "@/features/skincare/components/skincare-view"

export const metadata: Metadata = { title: "Skincare" }

export default function SkincarePage() {
  return <SkincareView />
}
