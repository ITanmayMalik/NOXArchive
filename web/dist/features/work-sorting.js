import {esc,statuses} from "../store.js";
const labels={type:"Type",key:"Key",summary:"Summary",status:"Status",sprint:"Sprint",assignee:"Assignee",points:"Points"};
const collator=new Intl.Collator(undefined,{numeric:true,sensitivity:"base"});

/** Returns a sorted copy without changing stored drag order or task records. @param {Array<object>} tasks Visible tasks. @param {object} state Workspace containing sprint names and fallback keys. @param {object} sort Column and direction. @returns {Array<object>} Stable sorted tasks. */
export function sortWorkTasks(tasks,state,sort={}){
  if(!Object.hasOwn(labels,sort.column)||!["asc","desc"].includes(sort.direction))return tasks;
  const sprints=new Map((state.sprints||[]).map(sprint=>[sprint.id,sprint.title]));
  /** Reads one comparable column value. @param {object} task Task record. @returns {string|number} Comparable value. */
  function value(task){switch(sort.column){
    case "summary":return task.title||"";
    case "status":return statuses.indexOf(task.status);
    case "points":return Number.isFinite(Number(task.points))?Number(task.points):0;
    case "sprint":return sprints.get(task.sprintId)||"Backlog";
    case "key":return task.key||`BLT-${state.tasks.findIndex(item=>item.id===task.id)+1}`;
    case "assignee":return task.assignee||"Unassigned";
    default:return task.type||"";
  }}
  const sign=sort.direction==="desc"?-1:1;
  return tasks.map((task,index)=>({task,index})).sort((a,b)=>{const av=value(a.task),bv=value(b.task),comparison=typeof av==="number"?av-bv:collator.compare(av,bv);return comparison*sign||a.index-b.index;}).map(item=>item.task);
}

/** Renders an accessible sortable column heading with a visible state indicator. @param {string} column Supported column identity. @param {object} sort Current sort. @returns {string} Table header. */
export function sortHeading(column,sort={}){
  const active=sort.column===column&&["asc","desc"].includes(sort.direction),descending=active&&sort.direction==="asc";
  return `<th scope="col" aria-sort="${active?sort.direction==="asc"?"ascending":"descending":"none"}"><button type="button" class="task-sort-button" data-task-sort="${column}" aria-label="Sort by ${esc(labels[column])}, ${descending?"descending":"ascending"}"><span>${labels[column]}</span><span class="task-sort-indicator" aria-hidden="true">${active?sort.direction==="asc"?"↑":"↓":"↕"}</span></button></th>`;
}

/** Binds column sorting while restoring keyboard focus and scroll after rerender. @param {Function} render Renders the active route. @param {object} ui Shared transient UI state. @returns {Function} Removes the listener. */
export function bindWorkSorting(render,ui){
  /** Applies a clicked sort without mutating workspace data. @param {MouseEvent} event Header activation. */
  function click(event){const button=event.target.closest?.("[data-task-sort]");if(!button||!Object.hasOwn(labels,button.dataset.taskSort))return;
    const column=button.dataset.taskSort,wrappers=[...document.querySelectorAll(".jira-table-wrap")],wrapper=button.closest(".jira-table-wrap"),index=wrappers.indexOf(wrapper),left=wrapper.scrollLeft,x=scrollX,y=scrollY;
    ui.taskSort={column,direction:ui.taskSort?.column===column&&ui.taskSort.direction==="asc"?"desc":"asc"};
    render();const replacement=document.querySelectorAll(".jira-table-wrap")[index];replacement?.querySelector(`[data-task-sort="${column}"]`)?.focus({preventScroll:true});if(replacement)replacement.scrollLeft=left;window.scrollTo(x,y);
  }
  document.addEventListener("click",click);return ()=>document.removeEventListener("click",click);
}
