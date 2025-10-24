export default function UserMessage({ message }) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%]">
          <div className="bg-blue-500 text-white rounded-2xl rounded-br-md px-4 py-3">
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
          <div className="text-xs text-gray-500 mt-1 text-right">
            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
      </div>
    )
  }