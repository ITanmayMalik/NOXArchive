/** Filters progressive-enhancement FAQs without replacing native disclosures or changing routes. @returns {Function} Removes listeners. */
export function bindFaqNavigation() {
  /** Filters topics and matching questions, keeping answer text searchable. @param {Element} root FAQ section. @param {string} topic Selected topic or all. */
  function filter(root,topic=root.dataset.faqTopic||"all") {
    root.dataset.faqTopic=topic;
    const query=root.querySelector("[data-faq-search]")?.value.trim().toLocaleLowerCase()||"";
    let matches=0;
    root.querySelectorAll(".plan-faq-group").forEach(group=>{
      let count=0;
      group.querySelectorAll("details").forEach(item=>{const shown=(topic==="all"||group.id===topic)&&(!query||item.textContent.toLocaleLowerCase().includes(query));item.hidden=!shown;if(shown)count++;});
      group.hidden=count===0;matches+=count;
    });
    root.querySelectorAll("[data-faq-jump]").forEach(button=>button.setAttribute("aria-pressed",String(button.dataset.faqJump===topic)));
    root.querySelector(".faq-no-results").hidden=matches!==0;
    root.querySelector(".faq-result-status").textContent=`${matches} answers found`;
  }
  /** Selects a topic without adding a new browser-history entry. @param {MouseEvent} event Topic click. */
  function click(event) {
    const button=event.target.closest?.("[data-faq-jump]");if(!button)return;
    const root=button.closest(".plan-faq-section");if(!root)return;
    filter(root,button.dataset.faqJump);
  }
  /** Updates matching questions while retaining search focus. @param {InputEvent} event Search edit. */
  function input(event){if(event.target.matches?.("[data-faq-search]"))filter(event.target.closest(".plan-faq-section"));}
  document.addEventListener("click",click);document.addEventListener("input",input);
  return ()=>{document.removeEventListener("click",click);document.removeEventListener("input",input);};
}
