export function offerEligible(offer, { total, qualifyingBookings, now = new Date() }) {
  return Boolean(offer?.freeFood?.available)
    && new Date(offer.validUntil).getTime() >= now.getTime()
    && Number(total) >= Number(offer.minAmount)
    && Number(qualifyingBookings) >= Number(offer.requiredOrders);
}

export function rankEligibleOffers(offers) {
  return [...offers].sort((first, second) => (
    Number(second.minAmount) - Number(first.minAmount)
    || Number(second.requiredOrders) - Number(first.requiredOrders)
  ));
}
