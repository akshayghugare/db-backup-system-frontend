import { requestJson } from "./client.js";

const id = (value) => encodeURIComponent(value);

const query = (params) => {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
};

/**
 * listUsers("PENDING") keeps working; listUsers("PENDING", { segment: "blocked", q: "ana" }) adds filters.
 * listUsers({ status, segment, q }) is accepted too.
 */
export const listUsers = async (status = "", { segment, q } = {}) => {
  const params = typeof status === "object" && status !== null ? status : { status, segment, q };
  return (await requestJson(`/api/admin/users${query({ status: params.status, segment: params.segment, q: params.q })}`)).data;
};

export const approveUser = async (userId) =>
  (await requestJson(`/api/admin/users/${id(userId)}/approve`, { method: "POST" })).data;

export const rejectUser = async (userId) =>
  (await requestJson(`/api/admin/users/${id(userId)}/reject`, { method: "POST" })).data;

/* ---------------------------- user management ---------------------------- */

export const blockUser = async (userId, reason) =>
  (await requestJson(`/api/admin/users/${id(userId)}/block`, { method: "POST", body: reason ? { reason } : {} })).data;

export const unblockUser = async (userId) =>
  (await requestJson(`/api/admin/users/${id(userId)}/unblock`, { method: "POST", body: {} })).data;

export const resetFreeUses = async (userId) =>
  (await requestJson(`/api/admin/users/${id(userId)}/free-uses`, { method: "POST", body: { action: "reset" } })).data;

export const addBonusFreeUses = async (userId, amount) =>
  (await requestJson(`/api/admin/users/${id(userId)}/free-uses`, { method: "POST", body: { action: "bonus", amount } })).data;

/** days = 0 removes complimentary premium. */
export const setComplimentaryPremium = async (userId, days) =>
  (await requestJson(`/api/admin/users/${id(userId)}/premium`, { method: "POST", body: { days } })).data;

/* -------------------------------- billing -------------------------------- */

export const getBillingOverview = async () => (await requestJson("/api/admin/billing/overview")).data;

export const getAdminSettings = async () => (await requestJson("/api/admin/settings")).data;

export const updateAdminSettings = async (settings) =>
  (await requestJson("/api/admin/settings", { method: "PUT", body: settings })).data;

export const listPlans = async () => (await requestJson("/api/admin/plans")).data;

export const createPlan = async (plan) => (await requestJson("/api/admin/plans", { method: "POST", body: plan })).data;

export const updatePlan = async (planId, changes) =>
  (await requestJson(`/api/admin/plans/${id(planId)}`, { method: "PUT", body: changes })).data;

export const listSubscriptions = async (filter = "") =>
  (await requestJson(`/api/admin/subscriptions${query({ filter })}`)).data;

export const cancelSubscription = async (subscriptionId, atPeriodEnd = true) =>
  (await requestJson(`/api/admin/subscriptions/${id(subscriptionId)}/cancel`, { method: "POST", body: { at_period_end: atPeriodEnd } })).data;

export const listPayments = async (status = "") => (await requestJson(`/api/admin/payments${query({ status })}`)).data;

export const listPromotions = async () => (await requestJson("/api/admin/promotions")).data;

export const createPromotion = async (promotion) =>
  (await requestJson("/api/admin/promotions", { method: "POST", body: promotion })).data;

export const updatePromotion = async (promotionId, changes) =>
  (await requestJson(`/api/admin/promotions/${id(promotionId)}`, { method: "PUT", body: changes })).data;

/* -------------------------------- licenses ------------------------------- */

export const listLicenses = async (q = "") => (await requestJson(`/api/admin/licenses${query({ q })}`)).data ?? [];

/** Permanent. */
export const revokeLicense = async (licenseId, reason) =>
  (await requestJson(`/api/admin/licenses/${id(licenseId)}/revoke`, { method: "POST", body: reason ? { reason } : {} })).data;

/** Signs the key out of every computer → `{ reset: n }`. */
export const resetLicenseDevices = async (licenseId) =>
  (await requestJson(`/api/admin/licenses/${id(licenseId)}/reset-devices`, { method: "POST", body: {} })).data;

/** Issues a new key for the user (e.g. after a revoke) → `{ id, user: AdminUser }`. */
export const issueLicense = async (userId) =>
  (await requestJson(`/api/admin/users/${id(userId)}/license`, { method: "POST", body: {} })).data;
