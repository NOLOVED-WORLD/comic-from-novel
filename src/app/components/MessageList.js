import UserMessage from './UserMessage'
import AssistantMessage from './AssistantMessage'

export default function MessageList({ messages, onUpdateMessage }) {
  return (
    <div className="p-5 space-y-6">
      {messages.map((message) => (
        <div key={message.id} className="flex flex-col">
          {message.type === 'user' ? (
            <UserMessage message={message} />
          ) : (
            <AssistantMessage message={message} onUpdateMessage={onUpdateMessage} />
          )}
        </div>
      ))}
    </div>
  )
}