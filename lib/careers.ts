export const packages = [
  { id: "resume", name: "Professional résumé", cents: 4900 },
  { id: "letter", name: "Résumé and cover letter", cents: 7900 },
  { id: "complete", name: "Complete career package", cents: 14900 },
] as const;

export const stages = {
  requested: "Request received",
  reviewing: "Under review",
  preparing: "In preparation",
  delivered: "Document ready",
  closed: "Closed",
};

export function parseIntake(form: FormData) {
  const plan = packages.find(item => item.id === form.get("package"));
  const role = form.get("role");
  if (!plan || form.get("consent") !== "yes" || typeof role !== "string") return null;
  const target = role.trim();
  if (target.length < 2 || target.length > 80 || /[\r\n@]/.test(target)) return null;
  return { consent_given: true, package_id: plan.id, target_role: target, price_cents: plan.cents };
}

export const checks = [
  ["Does your summary name your target role?", "Start with the role you want and one relevant strength."],
  ["Do you show results in numbers?", "Show the scale of a project with a volume, time saved or percentage."],
  ["Do your skills match the posting?", "Use the job description’s wording for skills you can demonstrate."],
  ["Are dates and job titles easy to scan?", "Use consistent dates and list your most recent role first."],
  ["Have you checked your contact details?", "Confirm your email and phone number before you apply."],
] as const;

export function recommendations(answers: FormData) {
  return checks.flatMap(([, tip], i) => answers.get(String(i)) === "yes" ? [] : [tip]);
}

export const customerUpdates = {
  requested: "We received your request. No charge was made. Check here for updates.",
  reviewing: "Your writer is reviewing your request. Confirm scope and timing before work starts.",
  preparing: "Your document is in preparation. Return here for your private download.",
  delivered: "Your document is ready. Save a copy and verify names, dates and achievements before applying.",
  closed: "This request is closed. You can start another when requests are open.",
} satisfies Record<keyof typeof stages, string>;

export const nextStage = { requested: "reviewing", reviewing: "preparing", preparing: "delivered" } as const;

// No real order identifier or payment API. Only used in the synthetic rehearsal.
export function rehearseCheckout(packageId: string, scenario: "approved" | "declined" | "cancelled") {
  const plan = packages.find(item => item.id === packageId);
  if (!plan || !["approved", "declined", "cancelled"].includes(scenario)) throw new Error("Invalid rehearsal");
  return { simulation: true, packageId, scenario, amountCents: plan.cents, chargedCents: 0 } as const;
}
