import type { Metadata } from "next"
import { Suspense } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { MindView } from "@/features/mental/components/mind-view"

export const metadata: Metadata = {
  title: "Benessere Mentale",
  description: "Readiness corpo-mente, check-in rapido, respiro guidato e ristrutturazione pensieri CBT.",
}

function MindSkeleton() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-16 w-72 rounded-2xl" />
      <Skeleton className="h-44 rounded-2xl" />
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </div>
  )
}

export default function MindPage() {
  return (
    <Suspense fallback={<MindSkeleton />}>
      <MindView />
    </Suspense>
  )
}
