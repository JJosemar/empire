import { useState, useRef } from "react";
import { Upload, Loader2, CheckCircle, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/use-toast";
import { supabase } from "@/integrations/supabase/client";

interface PaymentUploadProps {
  planId: string;
  planName: string;
  amount: number;
  entity: string | null;
  reference: string | null;
  onSuccess: () => void;
}

export function PaymentUpload({
  planId,
  planName,
  amount,
  entity,
  reference,
  onSuccess,
}: PaymentUploadProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      toast({
        title: "Tipo de ficheiro inválido",
        description: "Apenas imagens (JPG, PNG, WebP) e PDFs são aceites.",
        variant: "destructive",
      });
      return;
    }

    // Validate file size (5MB max)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: "Ficheiro muito grande",
        description: "O tamanho máximo é 5MB.",
        variant: "destructive",
      });
      return;
    }

    setUploading(true);
    setUploadStatus('idle');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Utilizador não autenticado');

      // Upload file to storage
      const extensionByType: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'application/pdf': 'pdf',
      };
      const fileExt = extensionByType[file.type];
      if (!fileExt) throw new Error('Formato de ficheiro não suportado');
      const fileName = user.id + '/payment-proofs/' + crypto.randomUUID() + '.' + fileExt;
      
      const { error: uploadError } = await supabase.storage
        .from('uploads')
        .upload(fileName, file, { contentType: file.type, cacheControl: '3600', upsert: false });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('uploads')
        .getPublicUrl(fileName);

      // Create subscription record
      const { error: subError } = await supabase
        .from('user_subscriptions')
        .insert({
          user_id: user.id,
          plan_id: planId,
          status: 'pending',
          payment_proof_url: urlData.publicUrl,
        });

      if (subError) throw subError;

      setUploadStatus('success');
      toast({
        title: "Comprovativo enviado!",
        description: "O seu pagamento está a aguardar validação.",
      });
      
      onSuccess();
    } catch (error: any) {
      console.error('Upload error:', error);
      setUploadStatus('error');
      toast({
        title: "Erro ao enviar",
        description: error.message || "Tente novamente.",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  return (
    <Card className="border-empire-gold/30">
      <CardHeader>
        <CardTitle className="text-lg">Dados para Pagamento</CardTitle>
        <CardDescription>
          Realize o pagamento e envie o comprovativo para ativar o plano <strong>{planName}</strong>
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Payment Info */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-muted/50 rounded-lg">
          <div>
            <p className="text-xs text-muted-foreground">Entidade</p>
            <p className="font-mono font-bold text-lg">{entity || 'N/A'}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Referência</p>
            <p className="font-mono font-bold text-lg">{reference || 'N/A'}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Valor</p>
            <p className="font-bold text-lg text-empire-gold">{amount.toLocaleString('pt-AO')} Kz</p>
          </div>
        </div>

        {/* Upload Area */}
        <div className="relative">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.pdf"
            onChange={handleFileChange}
            className="hidden"
            disabled={uploading}
          />
          
          <Button
            variant="outline"
            className="w-full h-24 border-dashed border-2 hover:border-empire-gold hover:bg-empire-gold/5"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? (
              <div className="flex flex-col items-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin" />
                <span>A enviar...</span>
              </div>
            ) : uploadStatus === 'success' ? (
              <div className="flex flex-col items-center gap-2 text-green-500">
                <CheckCircle className="w-6 h-6" />
                <span>Enviado com sucesso!</span>
              </div>
            ) : uploadStatus === 'error' ? (
              <div className="flex flex-col items-center gap-2 text-destructive">
                <AlertCircle className="w-6 h-6" />
                <span>Erro - Clique para tentar novamente</span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Upload className="w-6 h-6" />
                <span>Clique para enviar comprovativo</span>
                <span className="text-xs text-muted-foreground">PDF ou Imagem (máx. 5MB)</span>
              </div>
            )}
          </Button>
        </div>

        <p className="text-xs text-muted-foreground text-center">
          Após o envio, o seu pagamento será validado automaticamente pelo nosso sistema.
        </p>
      </CardContent>
    </Card>
  );
}
