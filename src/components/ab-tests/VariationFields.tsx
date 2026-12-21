import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, X, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { convertImageToWebP } from "@/lib/imageOptimization";

export interface VariationConfig {
  // Order Bump
  orderbump_title?: string;
  orderbump_price?: number;
  orderbump_description?: string;
  orderbump_icon?: string;
  orderbump_active?: boolean;
  orderbump_image_url?: string;
  // Banner
  banner_active?: boolean;
  banner_url?: string;
  // Gateway
  payment_entity?: string;
  payment_reference?: string;
  payment_method?: string;
  gateway_name?: string;
  // Layout
  checkout_theme?: string;
  // Upsell
  upsell_title?: string;
  upsell_url?: string;
  upsell_delay_seconds?: number;
  upsell_active?: boolean;
  upsell_price?: number;
  upsell_copy?: string;
  upsell_page_template?: 'template_a' | 'template_b' | 'template_c';
  upsell_sequence_order?: number;
}

interface VariationFieldsProps {
  testType: string;
  variationName: string;
  isControl: boolean;
  config: VariationConfig;
  onChange: (config: VariationConfig) => void;
  currentCheckoutTheme?: string;
}




const UPSELL_TEMPLATES = [
  { value: 'template_a', label: 'Template A - Simples' },
  { value: 'template_b', label: 'Template B - Completo' },
  { value: 'template_c', label: 'Template C - Minimalista' },
];


const CHECKOUT_THEMES = [
  { value: 'checkout_1', label: 'Layout 1 - Clássico', description: 'Design tradicional com formulário à esquerda' },
  { value: 'checkout_2', label: 'Layout 2 - Moderno', description: 'Design moderno com cores vibrantes' },
];

export const VariationFields = ({ testType, variationName, isControl, config, onChange, currentCheckoutTheme }: VariationFieldsProps) => {
  const [uploadingOrderbump, setUploadingOrderbump] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const updateConfig = (updates: Partial<VariationConfig>) => {
    onChange({ ...config, ...updates });
  };

  const handleImageUpload = async (
    file: File, 
    type: 'orderbump' | 'banner',
    setUploading: (val: boolean) => void
  ) => {
    setUploading(true);
    try {
      const optimized = await convertImageToWebP(file);
      const fileExt = optimized.name.split('.').pop();
      const fileName = `${type}_${Date.now()}.${fileExt}`;
      const filePath = `ab-tests/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('ab-test-images')
        .upload(filePath, optimized);

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('ab-test-images')
        .getPublicUrl(filePath);

      if (type === 'orderbump') {
        updateConfig({ orderbump_image_url: publicUrl });
      } else {
        updateConfig({ banner_url: publicUrl });
      }
      
      toast.success("Imagem enviada com sucesso!");
    } catch (error: any) {
      console.error('Upload error:', error);
      toast.error("Erro ao enviar imagem: " + error.message);
    } finally {
      setUploading(false);
    }
  };

  const getCurrentThemeLabel = () => {
    const theme = CHECKOUT_THEMES.find(t => t.value === currentCheckoutTheme);
    return theme?.label || 'Não definido';
  };

  const getAvailableThemesForVariation = () => {
    // For control variation, show current theme
    if (isControl) {
      return CHECKOUT_THEMES.filter(t => t.value === currentCheckoutTheme);
    }
    // For other variations, show themes different from current
    return CHECKOUT_THEMES.filter(t => t.value !== currentCheckoutTheme);
  };

  const renderFields = () => {
    switch (testType) {
      case 'orderbump':
        return (
          <div className="space-y-3">
            {isControl && (
              <div className="p-3 rounded-lg bg-primary/10 border border-primary/20 mb-3">
                <p className="text-xs text-primary font-medium">Configuração Atual (Controle)</p>
                <p className="text-xs text-muted-foreground">Valores originais do order bump</p>
              </div>
            )}
            
            <div className="space-y-2">
              <Label className="text-sm">Título</Label>
              <Input
                placeholder="Ex: Garantia Estendida"
                value={config.orderbump_title || ''}
                onChange={(e) => updateConfig({ orderbump_title: e.target.value })}
                disabled={isControl}
              />
            </div>
            
            <div className="space-y-2">
              <Label className="text-sm">Preço (Kz)</Label>
              <Input
                type="number"
                step="1"
                placeholder="1500"
                value={config.orderbump_price || ''}
                onChange={(e) => updateConfig({ orderbump_price: parseFloat(e.target.value) || 0 })}
                disabled={isControl}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm">Descrição</Label>
              <Textarea
                placeholder="Descrição do order bump..."
                rows={2}
                value={config.orderbump_description || ''}
                onChange={(e) => updateConfig({ orderbump_description: e.target.value })}
                disabled={isControl}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm">Imagem</Label>
              {config.orderbump_image_url ? (
                <div className="relative">
                  <img 
                    src={config.orderbump_image_url} 
                    alt="Preview" 
                    className="w-full h-24 object-cover rounded-lg border"
                  />
                  {!isControl && (
                    <Button
                      type="button"
                      variant="destructive"
                      size="icon"
                      className="absolute top-1 right-1 h-6 w-6"
                      onClick={() => updateConfig({ orderbump_image_url: '' })}
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              ) : (
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*"
                    className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                    disabled={isControl || uploadingOrderbump}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImageUpload(file, 'orderbump', setUploadingOrderbump);
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    disabled={isControl || uploadingOrderbump}
                  >
                    {uploadingOrderbump ? (
                      <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Enviando...</>
                    ) : (
                      <><Upload className="h-4 w-4 mr-2" /> Upload de Imagem</>
                    )}
                  </Button>
                </div>
              )}
              {!isControl && !config.orderbump_image_url && (
                <p className="text-xs text-muted-foreground">Deixe vazio para manter a imagem atual</p>
              )}
            </div>
          </div>
        );

      case 'banner':
        return (
          <div className="space-y-3">
            {isControl && (
              <div className="p-3 rounded-lg bg-primary/10 border border-primary/20 mb-3">
                <p className="text-xs text-primary font-medium">Configuração Atual (Controle)</p>
                <p className="text-xs text-muted-foreground">Esta é a configuração atual do checkout selecionado. Apenas a Variação B pode ser editada.</p>
              </div>
            )}
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <div>
                <Label className="cursor-pointer">Mostrar Banner</Label>
                <p className="text-xs text-muted-foreground">Ativar exibição do banner</p>
              </div>
              <Switch
                checked={config.banner_active ?? true}
                onCheckedChange={(checked) => updateConfig({ banner_active: checked })}
                disabled={isControl}
              />
            </div>
            {config.banner_active !== false && (
              <div className="space-y-2">
                <Label className="text-sm">Banner</Label>
                {config.banner_url ? (
                  <div className="relative">
                    <img 
                      src={config.banner_url} 
                      alt="Banner Preview" 
                      className="w-full h-24 object-cover rounded-lg border"
                    />
                    {!isControl && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="absolute top-1 right-1 h-6 w-6"
                        onClick={() => updateConfig({ banner_url: '' })}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="relative">
                    <input
                      type="file"
                      accept="image/*"
                      className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed"
                      disabled={isControl || uploadingBanner}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImageUpload(file, 'banner', setUploadingBanner);
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      disabled={isControl || uploadingBanner}
                    >
                      {uploadingBanner ? (
                        <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Enviando...</>
                      ) : (
                        <><Upload className="h-4 w-4 mr-2" /> Upload de Banner</>
                      )}
                    </Button>
                  </div>
                )}
                {isControl && !config.banner_url && (
                  <p className="text-xs text-muted-foreground">Nenhum banner configurado no checkout atual</p>
                )}
              </div>
            )}
          </div>
        );

      case 'gateway':
        return (
          <div className="space-y-3">
            <div className="space-y-2">
              <Label className="text-sm">Nome do Gateway</Label>
              <Input
                placeholder="Ex: Gateway Principal"
                value={config.gateway_name || ''}
                onChange={(e) => updateConfig({ gateway_name: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">Para identificação nos relatórios</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-sm">Entidade</Label>
                <Input
                  placeholder="10116"
                  value={config.payment_entity || ''}
                  onChange={(e) => updateConfig({ payment_entity: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm">Referência</Label>
                <Input
                  placeholder="929822863"
                  value={config.payment_reference || ''}
                  onChange={(e) => updateConfig({ payment_reference: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">Método de Pagamento</Label>
              <Select
                value={config.payment_method || 'express'}
                onValueChange={(value) => updateConfig({ payment_method: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="express">Express (Upload de Comprovativo)</SelectItem>
                  <SelectItem value="reference">Referência Multibanco</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        );

      case 'checkout_layout':
        const availableThemes = getAvailableThemesForVariation();
        const currentTheme = CHECKOUT_THEMES.find(t => t.value === currentCheckoutTheme);
        
        return (
          <div className="space-y-4">
            {/* Current Theme Info */}
            {isControl && currentCheckoutTheme && (
              <div className="p-3 rounded-lg bg-primary/10 border border-primary/20">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-primary">Modelo Atual do Checkout</span>
                </div>
                <p className="text-sm font-semibold">{getCurrentThemeLabel()}</p>
                {currentTheme?.description && (
                  <p className="text-xs text-muted-foreground mt-1">{currentTheme.description}</p>
                )}
              </div>
            )}

            {!isControl && (
              <div className="space-y-2">
                <Label className="text-sm">Modelo para Testar</Label>
                <p className="text-xs text-muted-foreground mb-2">
                  Modelo atual: <span className="font-medium">{getCurrentThemeLabel()}</span>
                </p>
                <Select
                  value={config.checkout_theme || availableThemes[0]?.value || ''}
                  onValueChange={(value) => updateConfig({ checkout_theme: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um modelo diferente" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableThemes.map((theme) => (
                      <SelectItem key={theme.value} value={theme.value}>
                        <div className="flex flex-col">
                          <span>{theme.label}</span>
                          <span className="text-xs text-muted-foreground">{theme.description}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
        );

      case 'upsell':
        return (
          <div className="space-y-3">
            {/* Ativar/Desativar Upsell */}
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
              <div>
                <Label className="cursor-pointer">Mostrar Upsell</Label>
                <p className="text-xs text-muted-foreground">Ativar oferta de upsell</p>
              </div>
              <Switch
                checked={config.upsell_active ?? true}
                onCheckedChange={(checked) => updateConfig({ upsell_active: checked })}
              />
            </div>

            {config.upsell_active !== false && (
              <>
                <div className="space-y-2">
                  <Label className="text-sm">Título do Upsell</Label>
                  <Input
                    placeholder="Ex: Oferta Especial!"
                    value={config.upsell_title || ''}
                    onChange={(e) => updateConfig({ upsell_title: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm">Preço do Upsell (Kz)</Label>
                      <Input
                        type="number"
                        step="1"
                        placeholder="4900"
                        value={config.upsell_price || ''}
                        onChange={(e) => updateConfig({ upsell_price: parseFloat(e.target.value) || 0 })}
                      />
                    </div>
                  <div className="space-y-2">
                    <Label className="text-sm">Ordem na Sequência</Label>
                    <Input
                      type="number"
                      placeholder="1"
                      min={1}
                      value={config.upsell_sequence_order || 1}
                      onChange={(e) => updateConfig({ upsell_sequence_order: parseInt(e.target.value) || 1 })}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm">Copy de Venda</Label>
                  <Textarea
                    placeholder="Texto de venda para o upsell..."
                    rows={2}
                    value={config.upsell_copy || ''}
                    onChange={(e) => updateConfig({ upsell_copy: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-sm">Template da Página</Label>
                  <Select
                    value={config.upsell_page_template || 'template_a'}
                    onValueChange={(value: 'template_a' | 'template_b' | 'template_c') => 
                      updateConfig({ upsell_page_template: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {UPSELL_TEMPLATES.map((template) => (
                        <SelectItem key={template.value} value={template.value}>
                          {template.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm">URL do Produto</Label>
                  <Input
                    placeholder="https://exemplo.com/produto"
                    value={config.upsell_url || ''}
                    onChange={(e) => updateConfig({ upsell_url: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-sm">Delay de Exibição (segundos)</Label>
                  <Input
                    type="number"
                    placeholder="5"
                    value={config.upsell_delay_seconds || ''}
                    onChange={(e) => updateConfig({ upsell_delay_seconds: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </>
            )}
          </div>
        );

      default:
        return (
          <p className="text-sm text-muted-foreground">
            Selecione um tipo de teste para configurar as variações.
          </p>
        );
    }
  };

  return (
    <Card className="border-border/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          {isControl ? (
            <>
              <span className="text-lg">📋</span>
              Variação {variationName} (Controle)
            </>
          ) : (
            <>
              <span className="text-lg">🔄</span>
              Variação {variationName}
            </>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {renderFields()}
      </CardContent>
    </Card>
  );
};

export const getTestTypeDescription = (testType: string): string => {
  switch (testType) {
    case 'orderbump':
      return 'Teste preço, título, descrição, imagem, posição ou presença/ausência do order bump';
    case 'checkout_colors':
      return 'Teste diferentes esquemas de cores no checkout';
    case 'checkout_cta':
      return 'Compare diferentes textos e estilos do botão de ação';
    case 'banner':
      return 'Teste diferentes banners ou a presença/ausência de banner';
    case 'gateway':
      return 'Compare taxa de aprovação, erros e tempo de pagamento entre gateways';
    case 'checkout_layout':
      return 'Teste layouts, copy, prova social e estrutura de campos';
    case 'upsell':
      return 'Teste ofertas, preço, copy, templates e sequência de upsells';
    default:
      return 'Configure as variações do teste';
  }
};