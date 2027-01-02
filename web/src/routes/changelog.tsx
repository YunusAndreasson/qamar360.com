import { createFileRoute } from '@tanstack/react-router'

import { DocPage, docHead } from '#/components/doc-page'
import { monthOf, releases } from '#/lib/changelog'

export const Route = createFileRoute('/changelog')({
  head: () => {
    const head = docHead('Changelog', 'What changed in each version of the Qamar360 app.')
    // Nothing to read yet, so nothing for a search engine to list.
    if (releases.length === 0) head.meta.push({ name: 'robots', content: 'noindex' })
    return head
  },
  component: Changelog,
})

function Changelog() {
  return (
    <DocPage title="Changelog">
      {releases.map(({ version, date, notes }) => (
        <section key={version}>
          <h2>{version}</h2>
          <p className="doc-updated">{monthOf(date)}</p>
          <ul>
            {notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </section>
      ))}
    </DocPage>
  )
}
