import { useCallback, useEffect, useState } from "react";

import BillingOverview from "../components/admin/BillingOverview.jsx";
import FreePlanTab from "../components/admin/FreePlanTab.jsx";
import LicensesTab from "../components/admin/LicensesTab.jsx";
import PaymentsTab from "../components/admin/PaymentsTab.jsx";
import PlansTab from "../components/admin/PlansTab.jsx";
import PromotionsTab from "../components/admin/PromotionsTab.jsx";
import SubscriptionsTab from "../components/admin/SubscriptionsTab.jsx";
import { ActivityIcon, CreditCardIcon, KeyIcon, LayersIcon, ReceiptIcon, SlidersIcon, TagIcon } from "../components/Icons.jsx";
import AppLayout from "../components/layout/AppLayout.jsx";
import { useI18n } from "../i18n/I18nContext.jsx";

const TABS = [
  { id: "overview", label: "Overview", icon: <ActivityIcon />, Component: BillingOverview },
  { id: "plans", label: "Plans", icon: <LayersIcon />, Component: PlansTab },
  { id: "free", label: "Free plan & features", icon: <SlidersIcon />, Component: FreePlanTab },
  { id: "promotions", label: "Promotions", icon: <TagIcon />, Component: PromotionsTab },
  { id: "subscriptions", label: "Subscriptions", icon: <CreditCardIcon />, Component: SubscriptionsTab },
  { id: "licenses", label: "Licenses", icon: <KeyIcon />, Component: LicensesTab },
  { id: "payments", label: "Payments", icon: <ReceiptIcon />, Component: PaymentsTab },
];

const tabFromHash = () => {
  const id = window.location.hash.replace(/^#/, "");
  return TABS.some((tab) => tab.id === id) ? id : "overview";
};

export default function AdminBillingPage() {
  const { t, isRtl } = useI18n();
  const [active, setActive] = useState(tabFromHash);

  useEffect(() => {
    const onHash = () => setActive(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const select = useCallback((id) => {
    setActive(id);
    const url = `${window.location.pathname}${window.location.search}${id === "overview" ? "" : `#${id}`}`;
    window.history.replaceState(window.history.state, "", url);
  }, []);

  const onKeyDown = (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const index = TABS.findIndex((tab) => tab.id === active);
    const forward = isRtl ? event.key === "ArrowLeft" : event.key === "ArrowRight";
    const next = TABS[(index + (forward ? 1 : TABS.length - 1)) % TABS.length];
    select(next.id);
    document.getElementById(`billing-tab-${next.id}`)?.focus();
  };

  const current = TABS.find((tab) => tab.id === active) ?? TABS[0];
  const { Component } = current;

  return (
    <AppLayout
      title={t("Subscriptions & revenue")}
      subtitle={t("Analytics, plans and pricing, the free plan, promotion codes, subscriptions, license keys and payments.")}
    >
      <div className="mb-6 overflow-x-auto pb-1">
        <div role="tablist" aria-label={t("Billing sections")} className="capsule inline-flex min-w-max gap-1" onKeyDown={onKeyDown}>
          {TABS.map((tab) => {
            const selected = tab.id === active;
            return (
              <button
                key={tab.id}
                id={`billing-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls="billing-panel"
                tabIndex={selected ? 0 : -1}
                onClick={() => select(tab.id)}
                className="tab-pill"
              >
                {tab.icon}
                {t(tab.label)}
              </button>
            );
          })}
        </div>
      </div>

      <div id="billing-panel" role="tabpanel" aria-labelledby={`billing-tab-${current.id}`} key={current.id}>
        <Component />
      </div>
    </AppLayout>
  );
}
