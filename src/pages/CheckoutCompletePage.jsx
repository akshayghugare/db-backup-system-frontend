import { Link, useSearchParams } from "react-router-dom";

import AuthLayout from "../components/AuthLayout.jsx";
import { CheckIcon } from "../components/Icons.jsx";
import { Alert } from "../components/ui.jsx";
import { useT } from "../i18n/I18nContext.jsx";

/**
 * Where Stripe sends the browser after a payment (or the customer portal) started from the desktop app.
 * The desktop app confirms the payment by itself, so this page only tells the user to go back to it.
 */
export default function CheckoutCompletePage() {
  const t = useT();
  const [params] = useSearchParams();
  const cancelled = params.get("cancelled") === "1";
  const portal = params.get("portal") === "1";
  const title = cancelled ? t("Payment cancelled") : portal ? t("All done") : t("Payment received");
  const subtitle = cancelled
    ? t("No payment was taken. You can close this tab.")
    : portal
      ? t("Your changes are saved. You can close this tab.")
      : t("Thank you! Your Premium subscription is active.");
  const [goBackBefore, goBackAfter = ""] = t("Go back to the {app} app — it updates by itself within a few seconds.").split("{app}");

  return (
    <AuthLayout
      title={title}
      subtitle={subtitle}
      footer={
        <Link to="/billing" className="font-medium text-accent-soft hover:text-violet-200 hover:underline">
          {t("Open Plans & billing on the website")}
        </Link>
      }
    >
      <div className="space-y-4">
        {cancelled ? (
          <Alert tone="info">{t("Go back to the DB Backup & Restore app and choose a plan again whenever you like.")}</Alert>
        ) : (
          <>
            <div className="flex items-center gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-300">
                <CheckIcon size={18} />
              </span>
              <p className="text-[13.5px] text-emerald-100">
                {goBackBefore}
                <strong>DB Backup &amp; Restore</strong>
                {goBackAfter}
                {!portal && ` ${t("Your license key is also on Plans & billing on the website.")}`}
              </p>
            </div>
            <p className="text-[12.5px] text-faint">{t("You can close this browser tab.")}</p>
          </>
        )}
      </div>
    </AuthLayout>
  );
}
