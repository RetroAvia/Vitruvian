import type { Metadata } from "next"

import { PhotosView } from "@/features/photos/components/photos-view"

export const metadata: Metadata = { title: "Foto Progressi" }

export default function PhotosPage() {
  return <PhotosView />
}
