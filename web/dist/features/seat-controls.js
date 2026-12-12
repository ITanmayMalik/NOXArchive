import {PLANS} from "./plans.js";
import {BUSINESS_SEATS} from "./seat-pricing.js";
import {planReview} from "./plan-review.js";

/** Refreshes only price output so typing retains focus and an unfinished value can be corrected. @param {HTMLInputElement} input Seat field. @returns {boolean} Whether its current value is valid. */
function updateSeats(input){
 const panel=input.closest(".payment-review"),error=panel.querySelector("#business-seat-error");
 if(!input.validity.valid){
  input.setAttribute("aria-invalid","true");error.textContent="Enter a whole number from 2 to 99.";
  panel.querySelector(".payment-review-total strong").textContent="—";panel.querySelector(".payment-review-total p").textContent="Enter a valid seat count to calculate pricing.";panel.querySelector(".payment-price-breakdown").hidden=true;panel.querySelector(".business-seat-unit").textContent="Quote unavailable until the seat count is valid.";return false;
 }
 input.removeAttribute("aria-invalid");error.textContent="";
 const quantity=input.valueAsNumber,next=document.createElement("template");next.innerHTML=planReview(PLANS.business,panel.dataset.annual==="true",quantity);
 for(const selector of [".business-seat-unit",".payment-price-breakdown",".payment-review-total"])panel.querySelector(selector).replaceWith(next.content.querySelector(selector));
 panel.dataset.seatCount=quantity;
 panel.querySelector('[data-seat-adjust="-1"]').disabled=quantity===BUSINESS_SEATS.minimum;
 panel.querySelector('[data-seat-adjust="1"]').disabled=quantity===BUSINESS_SEATS.maximum;
 return true;
}

/** Binds accessible typing and stepper controls while keeping dialog focus stable. @returns {Function} Listener cleanup. */
export function bindSeatControls(){
 /** Validates each typed value without replacing the active field. @param {Event} event Input event. */
 function input(event){if(event.target.id==="business-seat-count")updateSeats(event.target);}
 /** Adjusts the current valid quantity; invalid draft text resets to the minimum. @param {MouseEvent} event Activation. */
 function click(event){const button=event.target.closest?.("[data-seat-adjust]");if(!button)return;const field=button.closest(".payment-review").querySelector("#business-seat-count");const current=field.validity.valid?field.valueAsNumber:BUSINESS_SEATS.minimum;field.value=Math.min(BUSINESS_SEATS.maximum,Math.max(BUSINESS_SEATS.minimum,current+Number(button.dataset.seatAdjust)));updateSeats(field);}
 document.addEventListener("input",input);document.addEventListener("click",click);
 return ()=>{document.removeEventListener("input",input);document.removeEventListener("click",click);};
}
