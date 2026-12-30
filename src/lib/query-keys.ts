/** Chiavi di cache TanStack Query centralizzate: invalidazioni sempre coerenti. */
export const queryKeys = {
  profile: ["profile"] as const,
  checkups: {
    all: ["checkups"] as const,
    detail: (id: string) => ["checkups", id] as const,
  },
  circumferences: ["circumferences"] as const,
  protocols: ["bia-protocols"] as const,
  sites: ["measurement-sites"] as const,
  labs: {
    results: ["labs", "results"] as const,
    analytes: ["labs", "analytes"] as const,
    reports: ["labs", "reports"] as const,
  },
  medical: ["medical-reports"] as const,
  supplements: {
    all: ["supplements"] as const,
    logs: (from: string) => ["supplements", "logs", from] as const,
    allLogs: ["supplements", "logs"] as const,
  },
  training: {
    plans: ["training", "plans"] as const,
    tree: (id: string) => ["training", "tree", id] as const,
    workouts: ["training", "workouts"] as const,
    recent: ["training", "recent"] as const,
    detail: (id: string) => ["training", "detail", id] as const,
    goals: ["training", "goals"] as const,
    mesocycles: ["training", "mesocycles"] as const,
    customExercises: ["training", "custom-exercises"] as const,
  },
  health: {
    allDays: ["health", "days"] as const,
    days: (n = 90) => ["health", "days", n] as const,
    link: ["health", "link"] as const,
  },
  diet: {
    plans: ["diet", "plans"] as const,
    tree: (id: string) => ["diet", "tree", id] as const,
    recipes: (id: string) => ["diet", "recipes", id] as const,
    logs: (from: string) => ["diet", "logs", from] as const,
    allLogs: ["diet", "logs"] as const,
    extras: (from: string) => ["diet", "extras", from] as const,
  },
  reminders: ["settings", "reminders"] as const,
  checkin: {
    all: ["checkin", "list"] as const,
    periods: ["checkin", "periods"] as const,
  },
  skincare: {
    products: ["skincare", "products"] as const,
    routines: ["skincare", "routines"] as const,
    logs: ["skincare", "logs"] as const,
  },
  photos: {
    list: ["photos", "list"] as const,
    urls: (paths: string[]) => ["photos", "urls", ...paths] as const,
  },
  mental: {
    logs: ["mental", "logs"] as const,
    thoughts: ["mental", "thoughts"] as const,
    sessions: ["mental", "sessions"] as const,
    cognitive: ["mental", "cognitive"] as const,
    dreams: ["mental", "dreams"] as const,
  },
} as const
