import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

export function Md({ children }: { children: string }) {
  return (
    <div className="md">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children: c }) => (
            <a href={href} target="_blank" rel="noreferrer noopener">
              {c}
            </a>
          )
        }}
      >
        {children}
      </Markdown>
    </div>
  )
}
