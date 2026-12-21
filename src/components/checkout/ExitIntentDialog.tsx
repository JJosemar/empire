import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { X, Gift } from "lucide-react";
import type { ExitPopupConfig } from "@/hooks/useExitIntentPopup";

interface ExitIntentDialogProps {
  open: boolean;
  config: ExitPopupConfig;
  onAccept: () => void;
  onDecline: () => void;
}

const formatDiscount = (config: ExitPopupConfig) => {
  if (config.discount_type === "percentage") {
    return `${config.discount_value}%`;
  }
  return `${config.discount_value.toLocaleString("pt-AO")} Kz`;
};

export function ExitIntentDialog({ open, config, onAccept, onDecline }: ExitIntentDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onDecline(); }}>
      <DialogContent
        className="max-w-md p-0 overflow-hidden border-0 [&>button]:hidden"
        style={{ backgroundColor: config.background_color, color: config.text_color }}
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
      >
        {/* Botão fechar custom */}
        <button
          type="button"
          onClick={onDecline}
          className="absolute right-3 top-3 z-10 rounded-full p-1.5 opacity-60 hover:opacity-100 transition-opacity"
          style={{ color: config.text_color }}
          aria-label="Fechar"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Faixa de destaque com o desconto */}
        <div
          className="px-6 py-3 text-center font-bold text-sm tracking-wide"
          style={{ backgroundColor: config.button_color, color: "#ffffff" }}
        >
          🎁 DESCONTO DE {formatDiscount(config)}
        </div>

        <div className="p-6 space-y-4 text-center">
          {config.image_url ? (
            <img
              src={config.image_url}
              alt="Oferta"
              className="mx-auto max-h-32 rounded-md object-contain"
            />
          ) : (
            <div
              className="mx-auto w-16 h-16 rounded-full flex items-center justify-center"
              style={{ backgroundColor: `${config.button_color}20` }}
            >
              <Gift className="h-8 w-8" style={{ color: config.button_color }} />
            </div>
          )}

          <h2
            className="text-xl font-bold leading-tight"
            style={{ color: config.text_color }}
          >
            {config.title}
          </h2>

          <p className="text-sm opacity-90 leading-relaxed" style={{ color: config.text_color }}>
            {config.message}
          </p>

          <Button
            type="button"
            onClick={onAccept}
            className="w-full text-base font-semibold py-6 hover:opacity-90 transition-opacity animate-soft-pulse"
            style={{ backgroundColor: config.button_color, color: "#ffffff" }}
          >
            {config.button_text}
          </Button>

          <button
            type="button"
            onClick={onDecline}
            className="text-xs opacity-60 hover:opacity-100 transition-opacity underline"
            style={{ color: config.text_color }}
          >
            Não, obrigado
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
