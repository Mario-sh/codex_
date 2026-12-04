/** Module fourni par le plugin `plansDesCours` de vite.config.ts : le plan de chaque parcours. */
declare module 'virtual:plans-des-cours' {
  const plans: Record<import('../content/parcours').IdLigne, import('./types').PlanCours>;
  export default plans;
}
