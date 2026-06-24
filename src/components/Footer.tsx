import type { Dataset } from '../types/launches.ts'

type FooterProps = {
  source: Dataset['source']
  generatedAt: string
}

// Render the ISO 8601 timestamp as a plain YYYY-MM-DD date (FR-014).
function formatDate(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10)
}

export function Footer({ source, generatedAt }: FooterProps) {
  return (
    <footer className="mt-6 text-sm text-slate-400">
      <p>
        Fuente:{' '}
        <a
          href={source.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sky-400 underline underline-offset-2 hover:text-sky-300"
        >
          {source.name}
        </a>{' '}
        (API v{source.apiVersion}). Datos actualizados el {formatDate(generatedAt)}.
      </p>
    </footer>
  )
}
