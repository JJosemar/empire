import { Badge } from "@/components/ui/badge"
import { useEffect, useState } from "react"

// Componente Timer Countdown com suporte a timestamp para persistência
export const CountdownTimer = ({ 
  initialMinutes = 5,
  message = "Oferta expira em:",
  storageKey,
  onExpire 
}: { 
  initialMinutes?: number
  message?: string
  storageKey?: string // Chave para persistir no sessionStorage
  onExpire?: () => void 
}) => {
  const [timeLeft, setTimeLeft] = useState(() => {
    // Se tiver storageKey, tentar recuperar o timestamp de início
    if (storageKey) {
      const stored = sessionStorage.getItem(storageKey)
      if (stored) {
        const { startTime, duration } = JSON.parse(stored)
        const elapsed = Math.floor((Date.now() - startTime) / 1000)
        const remaining = duration - elapsed
        return remaining > 0 ? remaining : 0
      }
      // Se não existir, criar novo
      const duration = initialMinutes * 60
      sessionStorage.setItem(storageKey, JSON.stringify({
        startTime: Date.now(),
        duration
      }))
      return duration
    }
    return initialMinutes * 60
  })

  // Reset timer when initialMinutes changes (apenas se não tiver storageKey)
  useEffect(() => {
    if (!storageKey) {
      setTimeLeft(initialMinutes * 60)
    }
  }, [initialMinutes, storageKey])

  useEffect(() => {
    if (timeLeft <= 0) {
      if (storageKey) {
        sessionStorage.removeItem(storageKey)
      }
      onExpire?.()
      return
    }

    const interval = setInterval(() => {
      if (storageKey) {
        // Recalcular baseado no timestamp real
        const stored = sessionStorage.getItem(storageKey)
        if (stored) {
          const { startTime, duration } = JSON.parse(stored)
          const elapsed = Math.floor((Date.now() - startTime) / 1000)
          const remaining = duration - elapsed
          setTimeLeft(remaining > 0 ? remaining : 0)
        }
      } else {
        setTimeLeft(prev => prev - 1)
      }
    }, 1000)

    return () => clearInterval(interval)
  }, [timeLeft, onExpire, storageKey])

  const minutes = Math.floor(timeLeft / 60)
  const seconds = timeLeft % 60

  const formatTime = `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`

  if (timeLeft <= 0) return null

  return (
    <Badge variant="destructive" className="text-sm px-4 py-1.5">
      ⏰ {message} {formatTime}
    </Badge>
  )
}
