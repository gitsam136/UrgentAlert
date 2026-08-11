// ============================================================
// Donor eligibility - a donor must wait 90 days (3 months)
// between whole-blood donations.
// ============================================================

const ELIGIBILITY_GAP_DAYS = 90;

function getEligibility(lastDonatedAt) {
  if (!lastDonatedAt) {
    return { isEligible: true, nextEligibleDate: null };
  }
  const last = new Date(lastDonatedAt);
  const next = new Date(last);
  next.setDate(next.getDate() + ELIGIBILITY_GAP_DAYS);

  const isEligible = next.getTime() <= Date.now();
  return { isEligible, nextEligibleDate: next.toISOString().split('T')[0] };
}

module.exports = { getEligibility, ELIGIBILITY_GAP_DAYS };
