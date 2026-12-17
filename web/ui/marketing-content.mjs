// The long form of each public page: headed sections and the questions people ask. Every claim describes what the app does.
export const content = {
  '/overview': {
    sections: [
      ['What NOX Archive is', [
        'NOX Archive is a project workspace that keeps the plan, the writing and the conversation about a project in the same place. A project holds its tasks, its Kanban board, its backlog and sprints, its timeline and calendar, its documents and sheets, its team chat and an encrypted vault for API keys. You open a project and everything about it is there, without hopping between a tracker, a document tool, a chat app and a notes folder.',
        'It runs in the browser and on Android. You can try it as a guest, with your work stored on your own device, and create an account when you want to sync it or invite other people.',
      ]],
      ['Plan the work', [
        'Every project has a backlog for ideas and requests that are not scheduled yet. Order it, give items story points, mark their type and group them into epics. When you are ready, move work into a sprint with a start date, an end date and a goal.',
        'The board shows each item by status, and you can define the statuses your team really uses. The timeline lays work out across weeks, the calendar shows what is due, and task dependencies make it clear what is waiting on what. Reports show story points completed and remaining so a review starts from facts.',
      ]],
      ['Write and calculate', [
        'Documents open on real Letter size pages with headers, footers and page numbers. The editor has paragraph styles, more than fifty fonts, sizes from 5 to 75, colours and highlights, lists, links, images, code blocks with a copy button and Mermaid diagrams. Images are compressed on your own device before they are stored.',
        'Sheets cover everyday spreadsheet work: formulas, number formats, borders, merged cells, frozen rows, filters, charts and pivot tables, with Excel and CSV export. Earlier versions of documents and sheets can be restored on an account.',
      ]],
      ['Talk where the work is', [
        'Each project has a group chat, and paid plans add direct messages between people. Because the conversation sits beside the tasks and documents, the reason behind a decision is easy to find again a month later.',
      ]],
      ['Keep secrets apart', [
        'API keys and other credentials belong in the encrypted vault, not in a chat message or a document. The vault is its own part of a project with its own unlock step, and the public pages of this site never load it.',
      ]],
      ['Move your material in and out', [
        'Import Word, spreadsheet, CSV, Markdown, HTML and text files, or bring documents in from Google Drive. Export documents as text or print them, and export sheets as Excel or CSV. Your work is not locked in.',
      ]],
    ],
    faqs: [
      ['Is there a free plan?', 'Yes. You can use the app as a guest or with a free account. Paid plans add more projects, people, storage and features such as direct messages. The plans page lists the current limits and prices.'],
      ['Does it work on phones?', 'There is an Android app, and the web workspace also works in a phone browser.'],
    ],
  },
  '/for-small-teams': {
    sections: [
      ['Why small teams outgrow a pile of tools', [
        'A team of three to twenty people rarely needs an enterprise system. It does need to know who is doing what, where the agreed notes are and what was decided last week. When those answers live in separate apps, someone spends their morning copying links between them, and new people never learn where to look.',
        'NOX Archive puts one project in one place. The tasks, the board, the documents, the sheets and the chat for that project share a sidebar, so onboarding a new teammate is mostly a matter of adding them.',
      ]],
      ['Run the week without ceremony', [
        'Keep a backlog of everything that could be done, then pick a handful of items for the week. Assign them, give them points if that helps you, and watch the board. A short sprint is a fine way to agree on what matters now, and you can ignore sprints completely if a simple board suits you better.',
        'Saved statuses, task types and custom fields let the board match the way you already talk about work, whether that is client jobs, content, events or software.',
      ]],
      ['Write things down once', [
        'Meeting notes, plans, proposals and checklists live in the project that they belong to. Documents print on proper pages with headers and page numbers when a client or a partner needs a clean copy. Sheets handle budgets, rosters and quick tallies without another subscription.',
        'Comments stay attached to the text you select, so feedback is not lost in a chat thread.',
      ]],
      ['Bring people in safely', [
        'Project owners decide who is in a project. Add people you have worked with before from a short list, or invite someone by email on a plan with invitations. Deleting a project takes a typed name and a held button, so it does not happen by accident.',
      ]],
      ['A day in a small team', [
        'Open the home page to see your projects and what is assigned to you. Move yesterday\'s finished card to done, check the group chat, add two notes from a call to the project document and drag a new request into the backlog. That is the whole routine, and all of it happens in one tab.',
      ]],
    ],
    faqs: [
      ['How many people can we add?', 'It depends on the plan. The free plan allows a small group, and paid plans allow more. The plans page lists the current limits.'],
      ['Do we have to use sprints?', 'No. A board and a backlog are enough on their own. Sprints and reports are there when you want them.'],
    ],
  },
  '/for-developers': {
    sections: [
      ['Planning that stays close to the code', [
        'Software work has a plan, a pile of technical notes and a handful of secrets. NOX Archive gives each of them a proper home inside the same project: a backlog and sprints for the plan, documents for the notes and an encrypted vault for the keys.',
        'Story points, epics, task types, dependencies and a timeline cover the parts of delivery that teams actually track, without a week of configuration first.',
      ]],
      ['Notes written for engineers', [
        'Documents take code blocks with a copy button, and a Mermaid block draws itself as a flowchart, sequence diagram or other figure under the code. Architecture notes, runbooks, release checklists and incident write ups can sit beside the tasks they explain.',
        'Headers, footers and page numbers make it easy to hand a specification to someone outside the team.',
      ]],
      ['Connect your repository', [
        'The development view can attach a repository to a project so that branches and commits are visible next to the work they belong to. Planning conversations can then start from what has actually landed.',
      ]],
      ['Keys do not belong in chat', [
        'The vault keeps project API keys and environment values encrypted, behind its own unlock step. Documentation can describe which key a service needs without ever containing the key itself.',
      ]],
      ['For solo developers too', [
        'If you build alone, use a project per product: a backlog for later, a short sprint for now, notes on how deployment works and the vault for the credentials you would otherwise keep in a text file. The Android app lets you capture an idea away from your desk.',
      ]],
    ],
    faqs: [
      ['Is the vault a replacement for a production secrets manager?', 'No. It is a safe place for a team to keep and share project keys. Production systems should still read secrets from their hosting platform or a dedicated secrets manager.'],
      ['Can I draw diagrams?', 'Yes. Put Mermaid code in a code block and the diagram appears below it.'],
    ],
  },
  '/for-growing-businesses': {
    sections: [
      ['Keep the picture as the team grows', [
        'At five people everyone knows everything. At thirty they do not. Separate projects keep each stream of work readable, and each has its own members, board, documents and chat.',
        'Backlogs make the queue visible, so new requests are ordered in the open instead of arriving in private messages.',
      ]],
      ['Plan and review with evidence', [
        'Sprints give each period a scope and a goal. Progress reports show story points completed and remaining, the timeline shows how work spreads across weeks and dependencies show where one team is waiting for another.',
        'Because notes live beside the plan, a review can open the decision record in the same place as the chart.',
      ]],
      ['Seats and ownership', [
        'The Business plan is priced per seat, with a discount on larger teams. Project owners control membership, and only the owner can change a project\'s settings or delete it.',
      ]],
      ['Documents people can send', [
        'Proposals, policies and reports print on Letter pages with headers and page numbers. Sheets export to Excel for the people who live there.',
      ]],
    ],
    faqs: [
      ['How is the Business plan priced?', 'Per seat, billed monthly or yearly. The plans page shows the current price and any discount for larger teams.'],
    ],
  },
  '/for-individuals': {
    sections: [
      ['A workspace for one', [
        'Personal projects stall when the plan is in your head and the notes are scattered. Give each one a project: a backlog for ideas, a board for what is in motion and a document for everything you want to remember.',
        'You can start as a guest with no account. Guest work stays on the device you are using.',
      ]],
      ['Study, side projects and life admin', [
        'Students can track assignments and keep reading notes. Makers can plan a build and keep a parts sheet. Anyone can run a move, a trip or a renovation as a small project with dates, costs and a checklist.',
      ]],
      ['Write without fuss', [
        'Use voice typing where your browser supports it, drop in images, and print a clean copy when you need one.',
      ]],
    ],
    faqs: [
      ['Do I need an account?', 'No. An account is only needed to sync between devices or to work with other people.'],
    ],
  },
  '/features/api-key-vault': {
    sections: [
      ['What goes in the vault', [
        'API keys, tokens, connection strings and environment values that a project needs. Each entry belongs to a project, so keys for one product are not mixed with another.',
      ]],
      ['How it is separated', [
        'The vault has its own unlock step and is not part of documents, chat or the public website. Write in your notes which key is needed, and keep the value in the vault.',
      ]],
      ['Good habits it supports', [
        'Rotate a key at the provider when someone leaves, give each service its own key with the least access it needs, and remove entries that are no longer used.',
      ]],
    ],
    faqs: [],
  },
  '/features/google-drive': {
    sections: [
      ['Bring documents in', [
        'Connect Google Drive and choose the files you want in a project. Imported material sits with the project\'s own documents, tasks and discussion.',
      ]],
      ['Send copies back', [
        'Export a copy to Drive when someone outside the project needs it. Your Drive stays yours, and you choose what moves in each direction.',
      ]],
      ['When it helps', [
        'Use it to start a project from existing briefs, to hand a finished document to a client or to keep a copy alongside your other files.',
      ]],
    ],
    faqs: [],
  },
};
