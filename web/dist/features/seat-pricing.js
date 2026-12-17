import {annualCents} from "./plans.js";
export const BUSINESS_SEATS=Object.freeze({minimum:2,maximum:99,discountFrom:11,discountPercent:10});

/** Validates paid capacity separately from project memberships. @param {object} plan Catalog policy. @param {number} seats Requested paid capacity. @returns {number} Validated quantity. */
export function paidSeatCount(plan,seats=plan.perSeat?BUSINESS_SEATS.minimum:1){
 if(!Number.isSafeInteger(seats)||seats<(plan.perSeat?BUSINESS_SEATS.minimum:1)||seats>(plan.perSeat?BUSINESS_SEATS.maximum:1))throw Error("Enter 2 to 99 Business seats; other plans use one subscription.");
 return seats;
}

/** Discounts the invoice subtotal once, after annual pricing, with cent rounding. @param {object} plan Catalog policy. @param {boolean} annual Annual invoice selection. @param {number} seats Requested capacity. @returns {object} Exact pre-tax invoice and discount amounts. */
export function seatQuote(plan,annual,seats=plan.perSeat?BUSINESS_SEATS.minimum:1){
 const quantity=paidSeatCount(plan,seats),unit=annual?annualCents(plan):plan.monthlyCents,subtotal=unit*quantity;
 const discountPercent=plan.perSeat&&quantity>=BUSINESS_SEATS.discountFrom?BUSINESS_SEATS.discountPercent:0;
 const discount=Math.round(subtotal*discountPercent/100);
 return {quantity,unit,subtotal,discountPercent,discount,total:subtotal-discount};
}
