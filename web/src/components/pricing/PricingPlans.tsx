"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Reveal } from "@/components/ui/Reveal";
import { WEB_APP_ON_SALE } from "@/lib/plans";
import { firstFree, overageNote, plansFor, shared } from "./content";
import { Estimator } from "./Estimator";
import { EnterpriseCard, PlanCard } from "./PlanCard";
import { usePricing } from "./PricingContext";
import { EASE, Segmented } from "./primitives";

/** Hero, product and billing switches, the selected product's cards, the shared-features and overage notes, and the estimator. */
export function PricingPlans() {
  const { product, setProduct, billing, setBilling } = usePricing();
  const reduce = useReducedMotion();
  const api = product === "api";

  return (
    <section className="pt-24 pb-24 sm:pt-32 sm:pb-32">
      <div className="container-x text-center">
        <Reveal>
          <h1 className="h-hero mx-auto max-w-[900px] text-balance">Pay for words, not seats.</h1>
        </Reveal>
        <Reveal delay={0.05}>
          <p className="lede mx-auto mt-6 max-w-[640px]">Every plan includes your voice, the fact check and the AI-detector score.</p>
        </Reveal>
        <Reveal delay={0.1} className="relative mt-10 flex flex-wrap items-center justify-center gap-3">
          {/* Anchors so /pricing#app and /pricing#api land here */}
          <span id="app" aria-hidden className="absolute -top-28" />
          <span id="api" aria-hidden className="absolute -top-28" />
          {WEB_APP_ON_SALE && (
            <Segmented label="Product" value={product} onChange={setProduct}
              options={[{ value: "app", label: "Web app" }, { value: "api", label: "API" }]} />
          )}
          <Segmented label="Billing period" value={billing} onChange={setBilling}
            options={[{ value: "annual", label: "Yearly · 2 months free" }, { value: "monthly", label: "Monthly" }]} />
        </Reveal>
      </div>

      <div id="plans" className="container-x mt-12 scroll-mt-24">
        {/* Heading order for assistive tech: h1 (hero) → h2 (plans) → h3 (each card). */}
        <h2 className="sr-only">Plans</h2>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={product}
            initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }} transition={{ duration: 0.4, ease: EASE }}>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {plansFor(product).map((p) => <PlanCard key={p.id} plan={p} billing={billing} />)}
              {api && <EnterpriseCard />}
            </div>

            <div className="mx-auto mt-10 max-w-[860px] space-y-3 text-center">
              <p className="text-[16px] leading-relaxed text-muted"><span className="font-semibold text-ink">All plans:</span> {shared[product]}</p>
              <p className="text-[15px] leading-relaxed text-caption">{overageNote[product]}</p>
              {!api && <p className="text-[15px] font-medium text-ink">{firstFree}</p>}
            </div>

            <div className="mt-14"><Estimator /></div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
