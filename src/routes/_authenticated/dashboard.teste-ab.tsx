import { createFileRoute } from "@tanstack/react-router";
import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Tooltip as ShadcnTooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useAdmin } from "@/hooks/useAdmin";
import { useToast } from "@/components/ui/use-toast";
import { calculateStatisticalSignificance, getMinimumSampleSize, shouldAutoApplyWinner } from "@/hooks/useABTestStatistics";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { VariationFields, VariationConfig, getTestTypeDescription } from "@/components/ab-tests/VariationFields";
import { ABTestMetricsCard } from "@/components/ab-tests/ABTestMetricsCard";
import { formatCurrencyKz } from "@/lib/utils";
import PageTransition from "@/components/PageTransition";

interface ABTest {
  id: string;
  name: string;
  test_type: string;
  checkout_id: string;
  checkout_name?: string;
  metric_primary: string;
  traffic_split: any;
  status: string;
  winner_variation: string | null;
  decision_mode: string;
  min_sample_size: number;
  confidence_level: number;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  variations: ABTestVariation[];
}

interface ABTestVariation {
  id: string;
  name: string;
  is_control: boolean;
  config: any;
  impressions: number;
  conversions: number;
  revenue: number;
}

const TEST_TYPES: { value: string; label: string; fullLabel: string }[] = [
  { value: 'checkout_layout', label: 'Layout', fullLabel: 'Layout do Checkout' },
  { value: 'orderbump', label: 'Order Bump', fullLabel: 'Order Bump' },
  { value: 'upsell', label: 'Upsell', fullLabel: 'Upsell' },
  { value: 'banner', label: 'Banner', fullLabel: 'Banner' },
  { value: 'gateway', label: 'Gateway', fullLabel: 'Gateway de Pagamento' },
];

const METRICS = [
  { value: 'conversion', label: 'Taxa de Conversão' },
  { value: 'revenue', label: 'Receita Total' },
  { value: 'avg_ticket', label: 'Ticket Médio' },
];

const ABTests = () => {
  const { user } = useAuth();
  const { isAdmin, loading: adminLoading } = useAdmin();
  const { toast } = useToast();
  const [tests, setTests] = useState<ABTest[]>([]);
  const [checkouts, setCheckouts] = useState<any[]>([]);
  const [orderbumps, setOrderbumps] = useState<any[]>([]);
  const [upsells, setUpsells] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const initialLoadRef = useRef(true);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [testToDelete, setTestToDelete] = useState<string | null>(null);
  const [selectedTest, setSelectedTest] = useState<ABTest | null>(null);
  const [saving, setSaving] = useState(false);
  const [activeTestType, setActiveTestType] = useState('checkout_layout');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [detailTest, setDetailTest] = useState<ABTest | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    test_type: 'checkout_layout',
    checkout_id: '',
    selected_orderbump_id: '',
    selected_upsell_id: '',
    metric_primary: 'conversion',
    traffic_split_a: 50,
    decision_mode: 'automatic',
    min_sample_size: 100,
    confidence_level: 95,
  });

  // Variation configurations
  const [variationConfigA, setVariationConfigA] = useState<VariationConfig>({});
  const [variationConfigB, setVariationConfigB] = useState<VariationConfig>({});

  useEffect(() => {
    if (user?.id) {
      loadTests();
      loadCheckouts();
    }
  }, [user?.id]);

  const loadTests = async () => {
    if (!user?.id) return;
    
    try {
      if (initialLoadRef.current) setLoading(true);
      
      const { data: testsData, error: testsError } = await supabase
        .from('ab_tests')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (testsError) throw testsError;

      const testsWithVariations = await Promise.all(
        (testsData || []).map(async (test) => {
          const { data: variations } = await supabase
            .from('ab_test_variations')
            .select('*')
            .eq('test_id', test.id);

          const variationsWithStats = await Promise.all(
            (variations || []).map(async (variation) => {
              const { count: impressions } = await supabase
                .from('ab_test_impressions')
                .select('*', { count: 'exact', head: true })
                .eq('variation_id', variation.id);

              const { count: conversions } = await supabase
                .from('ab_test_conversions')
                .select('*', { count: 'exact', head: true })
                .eq('variation_id', variation.id);

              const { data: revenueData } = await supabase
                .from('ab_test_conversions')
                .select('amount')
                .eq('variation_id', variation.id);

              const revenue = revenueData?.reduce((sum, c) => sum + Number(c.amount), 0) || 0;

              return {
                ...variation,
                impressions: impressions || 0,
                conversions: conversions || 0,
                revenue,
              };
            })
          );

          const { data: checkout } = await supabase
            .from('checkouts')
            .select('name')
            .eq('id', test.checkout_id)
            .maybeSingle();

          return {
            ...test,
            checkout_name: checkout?.name || 'Checkout removido',
            variations: variationsWithStats,
          };
        })
      );

      setTests(testsWithVariations);
    } catch (error: any) {
      console.error('Error loading tests:', error);
      toast({
        title: "Erro ao carregar testes",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
      initialLoadRef.current = false;
    }
  };

  const loadCheckouts = async () => {
    if (!user?.id) return;
    
    try {
      const { data, error } = await supabase
        .from('checkouts')
        .select('id, name, checkout_theme')
        .eq('user_id', user.id)
        .order('name');

      if (error) throw error;
      setCheckouts(data || []);
    } catch (error: any) {
      console.error('Error loading checkouts:', error);
    }
  };

  const loadOrderbumps = async (checkoutId: string) => {
    try {
      const { data, error } = await supabase
        .from('orderbumps')
        .select('id, name, value, description, icon')
        .eq('checkout_id', checkoutId)
        .eq('active', true)
        .order('name');

      if (error) throw error;
      setOrderbumps(data || []);
    } catch (error: any) {
      console.error('Error loading orderbumps:', error);
      setOrderbumps([]);
    }
  };

  const loadUpsells = async (checkoutId: string) => {
    try {
      const { data, error } = await supabase
        .from('upsells')
        .select('id, title, product_url, delay_seconds, display_order, condition')
        .eq('checkout_id', checkoutId)
        .eq('active', true)
        .order('display_order');

      if (error) throw error;
      setUpsells(data || []);
    } catch (error: any) {
      console.error('Error loading upsells:', error);
      setUpsells([]);
    }
  };

  const handleCheckoutChange = async (checkoutId: string) => {
    setFormData({ ...formData, checkout_id: checkoutId, selected_orderbump_id: '', selected_upsell_id: '' });
    setVariationConfigA({});
    setVariationConfigB({});
    
    if (formData.test_type === 'orderbump') {
      await loadOrderbumps(checkoutId);
    }
    
    if (formData.test_type === 'upsell') {
      await loadUpsells(checkoutId);
    }
  };

  const handleOrderbumpSelect = (orderbumpId: string) => {
    const selectedOb = orderbumps.find(ob => ob.id === orderbumpId);
    if (!selectedOb) return;

    const iconIsUrl = typeof selectedOb.icon === 'string' && selectedOb.icon.startsWith('http');
    const baseConfig: VariationConfig = {
      orderbump_title: selectedOb.name,
      orderbump_price: Number(selectedOb.value) || 0,
      orderbump_description: selectedOb.description || '',
      orderbump_image_url: iconIsUrl ? selectedOb.icon : '',
      orderbump_icon: !iconIsUrl && selectedOb.icon ? selectedOb.icon : '✨',
      orderbump_active: true,
    };

    setFormData({ ...formData, selected_orderbump_id: orderbumpId });
    setVariationConfigA(baseConfig);
    setVariationConfigB(baseConfig);
  };

  const handleUpsellSelect = (upsellId: string) => {
    const selectedUpsell = upsells.find(up => up.id === upsellId);
    if (!selectedUpsell) return;

    const baseConfig: VariationConfig = {
      upsell_title: selectedUpsell.title,
      upsell_url: selectedUpsell.product_url,
      upsell_delay_seconds: selectedUpsell.delay_seconds || 0,
      upsell_sequence_order: selectedUpsell.display_order || 1,
      upsell_active: true,
    };

    setFormData({ ...formData, selected_upsell_id: upsellId });
    setVariationConfigA(baseConfig);
    setVariationConfigB(baseConfig);
  };

  const handleCreateTest = async () => {
    if (!formData.name || !formData.checkout_id) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha o nome e selecione um checkout",
        variant: "destructive",
      });
      return;
    }

    try {
      setSaving(true);

      const { data: test, error: testError } = await supabase
        .from('ab_tests')
        .insert({
          user_id: user?.id,
          name: formData.name,
          test_type: formData.test_type,
          checkout_id: formData.checkout_id,
          metric_primary: formData.metric_primary,
          traffic_split: { A: formData.traffic_split_a, B: 100 - formData.traffic_split_a },
          decision_mode: formData.decision_mode,
          min_sample_size: formData.min_sample_size,
          confidence_level: formData.confidence_level,
          status: 'draft',
        })
        .select()
        .single();

      if (testError) throw testError;

      const { error: variationsError } = await supabase
        .from('ab_test_variations')
        .insert([
          {
            test_id: test.id,
            name: 'A',
            is_control: true,
            config: { label: 'Controle (Original)', ...variationConfigA },
          },
          {
            test_id: test.id,
            name: 'B',
            is_control: false,
            config: { label: 'Variação B', ...variationConfigB },
          },
        ]);

      if (variationsError) throw variationsError;

      toast({
        title: "Teste criado",
        description: "Configure as variações antes de iniciar o teste",
      });

      setCreateDialogOpen(false);
      resetForm();
      loadTests();
    } catch (error: any) {
      console.error('Error creating test:', error);
      toast({
        title: "Erro ao criar teste",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStartTest = async (testId: string) => {
    try {
      const { error } = await supabase
        .from('ab_tests')
        .update({ status: 'running', started_at: new Date().toISOString() })
        .eq('id', testId);

      if (error) throw error;

      toast({
        title: "Teste iniciado",
        description: "O teste A/B está agora em execução",
      });

      loadTests();
    } catch (error: any) {
      toast({
        title: "Erro ao iniciar teste",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handlePauseTest = async (testId: string) => {
    try {
      const { error } = await supabase
        .from('ab_tests')
        .update({ status: 'paused' })
        .eq('id', testId);

      if (error) throw error;

      toast({
        title: "Teste pausado",
        description: "O teste foi pausado",
      });

      loadTests();
    } catch (error: any) {
      toast({
        title: "Erro ao pausar teste",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleEndTest = async (testId: string, winnerVariationName?: string) => {
    try {
      const { error } = await supabase
        .from('ab_tests')
        .update({
          status: 'completed',
          ended_at: new Date().toISOString(),
          winner_variation: winnerVariationName || null,
        })
        .eq('id', testId);

      if (error) throw error;

      toast({
        title: "Teste finalizado",
        description: winnerVariationName 
          ? `Variação ${winnerVariationName} definida como vencedora`
          : "Teste encerrado sem vencedor definido",
      });

      loadTests();
    } catch (error: any) {
      toast({
        title: "Erro ao finalizar teste",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const confirmDeleteTest = async () => {
    if (!testToDelete) return;

    try {
      const { error } = await supabase
        .from('ab_tests')
        .delete()
        .eq('id', testToDelete);

      if (error) throw error;

      toast({
        title: "Teste removido",
        description: "O teste A/B foi removido com sucesso",
      });

      setDeleteDialogOpen(false);
      setTestToDelete(null);
      loadTests();
    } catch (error: any) {
      toast({
        title: "Erro ao remover teste",
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      test_type: activeTestType,
      checkout_id: '',
      selected_orderbump_id: '',
      selected_upsell_id: '',
      metric_primary: 'conversion',
      traffic_split_a: 50,
      decision_mode: 'automatic',
      min_sample_size: 100,
      confidence_level: 95,
    });
    setVariationConfigA({});
    setVariationConfigB({});
    setOrderbumps([]);
    setUpsells([]);
  };

  const handleTestTypeChange = (value: string) => {
    setFormData({ ...formData, test_type: value });
    setVariationConfigA({});
    setVariationConfigB({});
  };

  const openCreateDialogForType = (testType: string) => {
    setFormData(prev => ({ ...prev, test_type: testType }));
    setVariationConfigA({});
    setVariationConfigB({});
    setCreateDialogOpen(true);
  };

  const getTestsByType = (type: string) => {
    let filtered = tests.filter(t => t.test_type === type);
    if (statusFilter !== 'all') {
      filtered = filtered.filter(t => t.status === statusFilter);
    }
    return filtered;
  };

  const getTypeStats = (type: string) => {
    const typedTests = tests.filter(t => t.test_type === type);
    const active = typedTests.filter(t => t.status === 'running').length;
    const completed = typedTests.filter(t => t.status === 'completed').length;
    const paused = typedTests.filter(t => t.status === 'paused').length;
    const draft = typedTests.filter(t => t.status === 'draft').length;
    
    const avgUplift = typedTests
      .filter(t => t.status === 'completed' && t.variations.length >= 2)
      .reduce((sum, test) => {
        const control = test.variations.find(v => v.is_control);
        const winner = test.variations.find(v => v.name === test.winner_variation);
        if (!control || !winner || control.impressions === 0) return sum;
        const uplift = ((winner.conversions / winner.impressions) - (control.conversions / control.impressions)) / 
                       (control.conversions / control.impressions) * 100;
        return sum + uplift;
      }, 0) / (completed || 1);

    return { total: typedTests.length, active, completed, paused, draft, avgUplift };
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'running':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            Activo
          </span>
        );
      case 'paused':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-amber-500/10 text-amber-500 border border-amber-500/20">
            Pausado
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-blue-500/10 text-blue-400 border border-blue-500/20">
            Concluído
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-muted text-muted-foreground border border-border">
            Rascunho
          </span>
        );
    }
  };

  const getTestTypeInfo = (type: string) => {
    return TEST_TYPES.find(t => t.value === type) || { value: type, label: type, fullLabel: type };
  };

  const renderTestCard = (test: ABTest) => {
    const typeInfo = getTestTypeInfo(test.test_type);
    const totalImpressions = test.variations.reduce((sum, v) => sum + v.impressions, 0);
    const sampleProgress = Math.min((totalImpressions / 2 / test.min_sample_size) * 100, 100);
    
    let stats = null;
    if (test.variations.length >= 2) {
      const control = test.variations.find(v => v.is_control) || test.variations[0];
      const variation = test.variations.find(v => !v.is_control) || test.variations[1];
      stats = calculateStatisticalSignificance(
        { impressions: control.impressions, conversions: control.conversions, revenue: control.revenue },
        { impressions: variation.impressions, conversions: variation.conversions, revenue: variation.revenue },
        test.confidence_level
      );
    }

    return (
      <Card 
        key={test.id} 
        className="border-border/60 hover:border-border transition-colors cursor-pointer" 
        onClick={() => setDetailTest(test)}
      >
        <CardHeader className="pb-4">
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-base font-semibold tracking-tight">{test.name}</CardTitle>
              <CardDescription className="mt-1 text-sm text-muted-foreground">
                {test.checkout_name}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {getStatusBadge(test.status)}
              {test.winner_variation && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-medium bg-primary/10 text-primary border border-primary/20">
                  Vencedor: {test.winner_variation}
                </span>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Variations */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {test.variations.map((variation) => {
              const conversionRate = variation.impressions > 0 
                ? (variation.conversions / variation.impressions * 100).toFixed(2)
                : '0.00';
              
              const isWinner = test.winner_variation === variation.name;
              
              return (
                <div 
                  key={variation.id}
                  className={`p-4 rounded-lg border transition-colors ${
                    isWinner 
                      ? 'border-primary/40 bg-primary/5' 
                      : 'border-border/40 bg-muted/20'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-medium">
                      Variação {variation.name}
                      {variation.is_control && (
                        <span className="ml-2 text-[10px] text-muted-foreground uppercase tracking-wider">Controle</span>
                      )}
                    </span>
                    {isWinner && (
                      <span className="text-[10px] font-semibold text-primary uppercase tracking-wider">Vencedor</span>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div>
                      <p className="text-lg font-bold tabular-nums">{variation.impressions.toLocaleString()}</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Visitantes</p>
                    </div>
                    <div>
                      <p className="text-lg font-bold tabular-nums">{variation.conversions.toLocaleString()}</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Conversões</p>
                    </div>
                    <div>
                      <p className={`text-lg font-bold tabular-nums ${parseFloat(conversionRate) > 0 ? 'text-emerald-500' : ''}`}>{conversionRate}%</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Taxa</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Statistics - text only */}
          {stats && test.variations.length >= 2 && (
            <div className="flex flex-wrap items-center gap-6 px-4 py-3 rounded-lg bg-muted/30 border border-border/30 text-sm">
              <div>
                <span className={`font-semibold tabular-nums ${stats.uplift > 0 ? 'text-emerald-500' : stats.uplift < 0 ? 'text-red-500' : 'text-muted-foreground'}`}>
                  {stats.uplift > 0 ? '+' : ''}{stats.uplift.toFixed(1)}%
                </span>
                <p className="text-[10px] text-muted-foreground mt-0.5">Uplift</p>
              </div>
              
              <div className="h-6 w-px bg-border hidden sm:block" />
              
              <div>
                <span className={`font-semibold tabular-nums ${stats.isSignificant ? 'text-emerald-500' : 'text-amber-500'}`}>
                  {stats.confidenceLevel.toFixed(1)}%
                </span>
                <p className="text-[10px] text-muted-foreground mt-0.5">Confiança</p>
              </div>
              
              <div className="h-6 w-px bg-border hidden sm:block" />
              
              <div>
                <span className="font-semibold tabular-nums text-foreground">
                  {test.started_at 
                    ? `${Math.floor((Date.now() - new Date(test.started_at).getTime()) / (1000 * 60 * 60 * 24))}d`
                    : '0d'}
                </span>
                <p className="text-[10px] text-muted-foreground mt-0.5">Duração</p>
              </div>
            </div>
          )}

          {/* Sample Progress */}
          {test.status === 'running' && (
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Progresso da Amostra</span>
                <span className="font-medium tabular-nums">{Math.round(sampleProgress)}%</span>
              </div>
              <Progress value={sampleProgress} className="h-1.5" />
            </div>
          )}

          {/* Actions - text only, no icons */}
          <div className="flex gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
            {test.status === 'draft' && (
              <>
                <Button 
                  onClick={() => handleStartTest(test.id)}
                  className="flex-1"
                  size="sm"
                >
                  Iniciar Teste
                </Button>
                <Button 
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    setTestToDelete(test.id);
                    setDeleteDialogOpen(true);
                  }}
                >
                  Remover
                </Button>
              </>
            )}
            {test.status === 'running' && (
              <>
                <Button 
                  variant="outline"
                  onClick={() => handlePauseTest(test.id)}
                  className="flex-1"
                  size="sm"
                >
                  Pausar
                </Button>
                <Button 
                  onClick={() => {
                    const control = test.variations.find(v => v.is_control);
                    const variation = test.variations.find(v => !v.is_control);
                    if (control && variation && stats?.isSignificant) {
                      const winner = stats.conversionRateB > stats.conversionRateA ? variation.name : control.name;
                      handleEndTest(test.id, winner);
                    } else {
                      handleEndTest(test.id);
                    }
                  }}
                  className="flex-1"
                  size="sm"
                >
                  Finalizar
                </Button>
              </>
            )}
            {test.status === 'paused' && (
              <>
                <Button 
                  onClick={() => handleStartTest(test.id)}
                  className="flex-1"
                  size="sm"
                >
                  Retomar
                </Button>
                <Button 
                  variant="outline"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10"
                  onClick={() => {
                    setTestToDelete(test.id);
                    setDeleteDialogOpen(true);
                  }}
                >
                  Remover
                </Button>
              </>
            )}
            {test.status === 'completed' && (
              <Button 
                variant="outline"
                onClick={() => {
                  setTestToDelete(test.id);
                  setDeleteDialogOpen(true);
                }}
                className="flex-1 text-destructive hover:bg-destructive/10"
                size="sm"
              >
                Remover Teste
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderEmptyState = (testType: string) => {
    const typeInfo = getTestTypeInfo(testType);
    return (
      <Card className="border-dashed border-2 border-border/40">
        <CardContent className="flex flex-col items-center justify-center py-16">
          <h3 className="text-lg font-semibold mb-2">Nenhum teste de {typeInfo.fullLabel}</h3>
          <p className="text-muted-foreground text-center mb-6 max-w-md text-sm">
            Crie seu primeiro teste para começar a otimizar suas conversões
          </p>
          <Button 
            onClick={() => openCreateDialogForType(testType)}
            size="default"
          >
            Criar Primeiro Teste
          </Button>
        </CardContent>
      </Card>
    );
  };

  const renderTypeSummary = (testType: string) => {
    const stats = getTypeStats(testType);
    
    return (
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
        <div className="p-4 rounded-lg border border-border/50 bg-card">
          <p className="text-2xl font-bold tabular-nums">{stats.total}</p>
          <p className="text-xs text-muted-foreground mt-1">Total de Testes</p>
        </div>
        
        <div className="p-4 rounded-lg border border-border/50 bg-card">
          <p className="text-2xl font-bold tabular-nums text-emerald-500">{stats.active}</p>
          <p className="text-xs text-muted-foreground mt-1">Em Execução</p>
        </div>
        
        <div className="p-4 rounded-lg border border-border/50 bg-card">
          <p className="text-2xl font-bold tabular-nums text-blue-400">{stats.completed}</p>
          <p className="text-xs text-muted-foreground mt-1">Finalizados</p>
        </div>
        
        <div className="p-4 rounded-lg border border-border/50 bg-card">
          <p className="text-2xl font-bold tabular-nums text-amber-500">{stats.paused + stats.draft}</p>
          <p className="text-xs text-muted-foreground mt-1">Pausados</p>
        </div>
        
        <div className="p-4 rounded-lg border border-border/50 bg-card">
          <p className="text-2xl font-bold tabular-nums">
            {stats.avgUplift > 0 ? '+' : ''}{stats.avgUplift.toFixed(1)}%
          </p>
          <p className="text-xs text-muted-foreground mt-1">Ganho Médio</p>
        </div>
      </div>
    );
  };

  if ((loading && initialLoadRef.current) || adminLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const renderDetailDialog = () => {
    if (!detailTest) return null;
    
    const typeInfo = getTestTypeInfo(detailTest.test_type);
    let detailStats = null;
    if (detailTest.variations.length >= 2) {
      const control = detailTest.variations.find(v => v.is_control) || detailTest.variations[0];
      const variation = detailTest.variations.find(v => !v.is_control) || detailTest.variations[1];
      detailStats = calculateStatisticalSignificance(
        { impressions: control.impressions, conversions: control.conversions, revenue: control.revenue },
        { impressions: variation.impressions, conversions: variation.conversions, revenue: variation.revenue },
        detailTest.confidence_level
      );
    }

    const variationMetrics = detailTest.variations.map(v => ({
      id: v.id,
      name: v.name,
      isControl: v.is_control,
      impressions: v.impressions,
      conversions: v.conversions,
      revenue: v.revenue,
    }));

    return (
      <Dialog open={!!detailTest} onOpenChange={(open) => !open && setDetailTest(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto border-border/60 bg-gradient-to-b from-card to-background p-0">
          {/* Header */}
          <div className="border-b border-border/40 px-6 pt-6 pb-4">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold tracking-tight">
                {detailTest.name}
              </DialogTitle>
              <DialogDescription className="flex items-center gap-3 mt-1">
                <span>{detailTest.checkout_name}</span>
                <span className="text-border">·</span>
                <span>{typeInfo.fullLabel}</span>
                <span className="ml-auto">{getStatusBadge(detailTest.status)}</span>
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="px-6 py-5 space-y-5">
            {/* Quick Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-4 rounded-lg border border-border/40 bg-muted/20 text-center">
                <p className="text-2xl font-bold tabular-nums">
                  {detailTest.variations.reduce((s, v) => s + v.impressions, 0).toLocaleString()}
                </p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">Visitantes</p>
              </div>
              <div className="p-4 rounded-lg border border-border/40 bg-muted/20 text-center">
                <p className="text-2xl font-bold tabular-nums text-emerald-500">
                  {detailTest.variations.reduce((s, v) => s + v.conversions, 0).toLocaleString()}
                </p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">Conversões</p>
              </div>
              <div className="p-4 rounded-lg border border-border/40 bg-muted/20 text-center">
                <p className="text-2xl font-bold tabular-nums">
                  {formatCurrencyKz(detailTest.variations.reduce((s, v) => s + v.revenue, 0))}
                </p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">Receita</p>
              </div>
              <div className="p-4 rounded-lg border border-primary/20 bg-primary/5 text-center">
                <p className={`text-2xl font-bold tabular-nums ${detailStats && detailStats.uplift > 0 ? 'text-emerald-500' : detailStats && detailStats.uplift < 0 ? 'text-red-500' : 'text-muted-foreground'}`}>
                  {detailStats ? `${detailStats.uplift > 0 ? '+' : ''}${detailStats.uplift.toFixed(1)}%` : 'N/A'}
                </p>
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">Uplift</p>
              </div>
            </div>

            {/* Metrics Card */}
            {detailTest.variations.length >= 2 && detailStats && (
              <ABTestMetricsCard
                testType={detailTest.test_type}
                variations={variationMetrics}
                isSignificant={detailStats.isSignificant}
                confidenceLevel={detailStats.confidenceLevel}
              />
            )}

            {/* Variation Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {detailTest.variations.map((variation) => {
                const conversionRate = variation.impressions > 0
                  ? (variation.conversions / variation.impressions * 100).toFixed(2)
                  : '0.00';
                const isWinner = detailTest.winner_variation === variation.name;

                return (
                  <div
                    key={variation.id}
                    className={`p-4 rounded-lg border transition-colors ${
                      isWinner
                        ? 'border-primary/40 bg-primary/5'
                        : 'border-border/40 bg-muted/20'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-medium">
                        Variação {variation.name}
                        {variation.is_control && (
                          <span className="ml-2 text-[10px] text-muted-foreground uppercase tracking-wider">Controle</span>
                        )}
                      </span>
                      {isWinner && (
                        <span className="text-[10px] font-semibold text-primary uppercase tracking-wider">Vencedor</span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-lg font-bold tabular-nums">{variation.impressions.toLocaleString()}</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Visitantes</p>
                      </div>
                      <div>
                        <p className="text-lg font-bold tabular-nums">{variation.conversions.toLocaleString()}</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Conversões</p>
                      </div>
                      <div>
                        <p className={`text-lg font-bold tabular-nums ${parseFloat(conversionRate) > 0 ? 'text-emerald-500' : ''}`}>{conversionRate}%</p>
                        <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Taxa</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Test Config Summary */}
            <div className="p-4 rounded-lg bg-muted/20 border border-border/30 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3">Configuração do Teste</h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Métrica</p>
                  <p className="font-medium mt-0.5">{METRICS.find(m => m.value === detailTest.metric_primary)?.label || detailTest.metric_primary}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Tráfego</p>
                  <p className="font-medium mt-0.5">{detailTest.traffic_split?.A || 50}% / {detailTest.traffic_split?.B || 50}%</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Amostra Mín.</p>
                  <p className="font-medium mt-0.5">{detailTest.min_sample_size}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Confiança</p>
                  <p className="font-medium mt-0.5">{detailTest.confidence_level}%</p>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  };

  return (
    <PageTransition className="space-y-6">
      {/* Header - clean, no icons */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-4xl font-bold text-primary mb-2">Teste A/B</h1>
          <p className="text-muted-foreground">Otimize sua conversão testando variações do seu funil</p>
        </div>
        <Button 
          onClick={() => openCreateDialogForType(activeTestType)}
          size="default"
        >
          Novo Teste
        </Button>
      </div>

      {/* Test Types as Tabs - no icons */}
      <Tabs value={activeTestType} onValueChange={setActiveTestType} className="space-y-6">
        <TabsList className="h-auto gap-1 p-1 bg-muted/40 border border-border/40">
          {TEST_TYPES.map((type) => {
            const stats = getTypeStats(type.value);
            return (
              <TabsTrigger 
                key={type.value} 
                value={type.value}
                className="px-4 py-2 text-sm font-medium data-[state=active]:bg-background data-[state=active]:shadow-sm"
              >
                <span>{type.label}</span>
                {stats.total > 0 && (
                  <span className="ml-2 text-xs text-muted-foreground tabular-nums">
                    {stats.total}
                  </span>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>

        {TEST_TYPES.map((type) => {
          const filteredTests = getTestsByType(type.value);
          const stats = getTypeStats(type.value);
          
          return (
            <TabsContent key={type.value} value={type.value} className="space-y-6">
              {renderTypeSummary(type.value)}
              
              {/* Status Filter - no icon */}
              {stats.total > 0 && (
                <div className="flex items-center gap-3">
                  <span className="text-sm text-muted-foreground">Filtrar:</span>
                  <div className="flex gap-1">
                    {[
                      { value: 'all', label: 'Todos' },
                      { value: 'running', label: 'Activos' },
                      { value: 'paused', label: 'Pausados' },
                      { value: 'draft', label: 'Rascunho' },
                      { value: 'completed', label: 'Finalizados' },
                    ].map((filter) => (
                      <Button
                        key={filter.value}
                        variant={statusFilter === filter.value ? 'default' : 'ghost'}
                        size="sm"
                        className="h-7 px-3 text-xs"
                        onClick={() => setStatusFilter(filter.value)}
                      >
                        {filter.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {filteredTests.length === 0 ? (
                renderEmptyState(type.value)
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {filteredTests.map(renderTestCard)}
                </div>
              )}
            </TabsContent>
          );
        })}
      </Tabs>

      {/* Create Test Dialog - premium design */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto border-border/60 bg-gradient-to-b from-card to-background p-0">
          {/* Header with gold accent bar */}
          <div className="border-b border-border/40 px-6 pt-6 pb-4">
            <DialogHeader>
              <DialogTitle className="text-xl font-bold tracking-tight">
                Novo Teste A/B — {getTestTypeInfo(formData.test_type).fullLabel}
              </DialogTitle>
              <DialogDescription className="text-sm">
                Configure um novo teste de {getTestTypeInfo(formData.test_type).fullLabel.toLowerCase()}
              </DialogDescription>
            </DialogHeader>
          </div>

          <div className="px-6 py-5 space-y-5">
            {/* Name & Checkout - top section */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Nome do Teste *</Label>
                <Input
                  id="name"
                  placeholder={`Ex: Teste de ${getTestTypeInfo(formData.test_type).fullLabel.toLowerCase()}`}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="bg-muted/30 border-border/50 focus:border-primary/50"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Checkout *</Label>
                <Select
                  value={formData.checkout_id}
                  onValueChange={handleCheckoutChange}
                >
                  <SelectTrigger className="bg-muted/30 border-border/50">
                    <SelectValue placeholder="Selecione um checkout" />
                  </SelectTrigger>
                  <SelectContent>
                    {checkouts.map((checkout) => (
                      <SelectItem key={checkout.id} value={checkout.id}>
                        {checkout.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Order Bump Selection */}
            {formData.test_type === 'orderbump' && formData.checkout_id && (
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Order Bump a Testar *</Label>
                {orderbumps.length === 0 ? (
                  <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <p className="text-sm text-amber-500">
                      Nenhum order bump configurado para este checkout.
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Crie um order bump nas configurações do checkout primeiro.
                    </p>
                  </div>
                ) : (
                  <Select
                    value={formData.selected_orderbump_id}
                    onValueChange={handleOrderbumpSelect}
                  >
                    <SelectTrigger className="bg-muted/30 border-border/50">
                      {(() => {
                        const selected = orderbumps.find(o => o.id === formData.selected_orderbump_id);
                        if (!selected) return <SelectValue placeholder="Selecione um order bump" />;
                        return (
                          <div className="flex items-center gap-2 truncate">
                            <span className="truncate font-medium">{selected.name}</span>
                            <span className="shrink-0 text-muted-foreground">{formatCurrencyKz(selected.value)}</span>
                          </div>
                        );
                      })()}
                    </SelectTrigger>
                    <SelectContent className="max-w-[400px]">
                      {orderbumps.map((ob) => (
                        <SelectItem key={ob.id} value={ob.id}>
                          <span className="flex items-center gap-2 truncate">
                            <span className="truncate font-medium">{ob.name}</span>
                            <span className="shrink-0 text-muted-foreground">{formatCurrencyKz(ob.value)}</span>
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            {/* Upsell Selection */}
            {formData.test_type === 'upsell' && formData.checkout_id && (
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Upsell a Testar *</Label>
                {upsells.length === 0 ? (
                  <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/20">
                    <p className="text-sm text-amber-500">
                      Nenhum upsell configurado para este checkout.
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Crie um upsell nas configurações do checkout primeiro.
                    </p>
                  </div>
                ) : (
                  <Select
                    value={formData.selected_upsell_id}
                    onValueChange={handleUpsellSelect}
                  >
                    <SelectTrigger className="bg-muted/30 border-border/50">
                      {(() => {
                        const selected = upsells.find(u => u.id === formData.selected_upsell_id);
                        if (!selected) return <SelectValue placeholder="Selecione um upsell" />;
                        return (
                          <div className="flex items-center gap-2 truncate">
                            <span className="truncate font-medium">{selected.title}</span>
                            {selected.delay_seconds > 0 && (
                              <span className="shrink-0 text-muted-foreground text-xs">
                                ({selected.delay_seconds}s delay)
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </SelectTrigger>
                    <SelectContent className="max-w-[400px]">
                      {upsells.map((upsell) => (
                        <SelectItem key={upsell.id} value={upsell.id}>
                          <span className="flex items-center gap-2 truncate">
                            <span className="truncate font-medium">{upsell.title}</span>
                            {upsell.delay_seconds > 0 && (
                              <span className="shrink-0 text-muted-foreground text-xs">
                                ({upsell.delay_seconds}s delay)
                              </span>
                            )}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            )}

            {/* Dynamic Variation Fields */}
            {((formData.test_type === 'orderbump' && formData.selected_orderbump_id) || 
              (formData.test_type === 'upsell' && formData.selected_upsell_id) ||
              (formData.test_type !== 'orderbump' && formData.test_type !== 'upsell')) && (
              <>
                <div className="border-t border-border/30 pt-5">
                  <div className="mb-4">
                    <h4 className="text-sm font-semibold tracking-tight">Configuração das Variações</h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {formData.test_type === 'orderbump' 
                        ? 'Configure variações de preço, título, descrição e imagem para testar'
                        : formData.test_type === 'upsell'
                        ? 'Configure variações de título, copy e template para testar'
                        : 'Configure o que será testado em cada variação'
                      }
                    </p>
                  </div>
                  
                  <div className="grid gap-4 md:grid-cols-2">
                    <VariationFields
                      testType={formData.test_type}
                      variationName="A"
                      isControl={true}
                      config={variationConfigA}
                      onChange={setVariationConfigA}
                      currentCheckoutTheme={checkouts.find(c => c.id === formData.checkout_id)?.checkout_theme}
                    />
                    <VariationFields
                      testType={formData.test_type}
                      variationName="B"
                      isControl={false}
                      config={variationConfigB}
                      onChange={setVariationConfigB}
                      currentCheckoutTheme={checkouts.find(c => c.id === formData.checkout_id)?.checkout_theme}
                    />
                  </div>
                </div>
              </>
            )}

            {/* Settings section */}
            <div className="border-t border-border/30 pt-5 space-y-4">
              <h4 className="text-sm font-semibold tracking-tight mb-3">Parâmetros do Teste</h4>
              
              <TooltipProvider>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Métrica Principal</Label>
                  <Select
                    value={formData.metric_primary}
                    onValueChange={(value) => setFormData({ ...formData, metric_primary: value })}
                  >
                    <SelectTrigger className="bg-muted/30 border-border/50">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {METRICS.map((metric) => (
                        <SelectItem key={metric.value} value={metric.value}>
                          {metric.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-3">
                  <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Divisão de Tráfego</Label>
                  <div className="flex items-center gap-4">
                    <div className="flex-1">
                      <Slider
                        value={[formData.traffic_split_a]}
                        onValueChange={([value]) => setFormData({ ...formData, traffic_split_a: value })}
                        min={10}
                        max={90}
                        step={5}
                      />
                    </div>
                    <div className="flex gap-2 text-sm min-w-[100px]">
                      <Badge variant="outline" className="border-primary/30 text-primary">A: {formData.traffic_split_a}%</Badge>
                      <Badge variant="outline">B: {100 - formData.traffic_split_a}%</Badge>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Amostra Mínima</Label>
                    <Input
                      type="number"
                      value={formData.min_sample_size}
                      onChange={(e) => setFormData({ ...formData, min_sample_size: parseInt(e.target.value) || 100 })}
                      min={50}
                      className="bg-muted/30 border-border/50"
                    />
                    <p className="text-[10px] text-muted-foreground uppercase tracking-wider">Por variação</p>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Confiança Estatística</Label>
                    <Select
                      value={String(formData.confidence_level)}
                      onValueChange={(value) => setFormData({ ...formData, confidence_level: parseInt(value) })}
                    >
                      <SelectTrigger className="bg-muted/30 border-border/50">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="90">90%</SelectItem>
                        <SelectItem value="95">95%</SelectItem>
                        <SelectItem value="99">99%</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="flex items-center justify-between p-4 rounded-lg bg-muted/20 border border-border/30">
                  <div>
                    <Label className="cursor-pointer text-sm font-medium">Decisão Automática</Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Encerrar automaticamente quando significativo
                    </p>
                  </div>
                  <Switch
                    checked={formData.decision_mode === 'automatic'}
                    onCheckedChange={(checked) => 
                      setFormData({ ...formData, decision_mode: checked ? 'automatic' : 'manual' })
                    }
                  />
                </div>
              </TooltipProvider>
            </div>
          </div>

          {/* Footer with border */}
          <div className="border-t border-border/40 px-6 py-4 flex justify-end gap-3">
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)} className="border-border/50">
              Cancelar
            </Button>
            <Button onClick={handleCreateTest} disabled={saving} className="min-w-[120px]">
              {saving ? 'Criando...' : 'Criar Teste'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover Teste A/B</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover este teste? Todos os dados de impressões e conversões serão perdidos. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteTest}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Detail Dialog */}
      {renderDetailDialog()}
    </PageTransition>
  );
};

export default ABTests;

export const Route = createFileRoute("/_authenticated/dashboard/teste-ab")({
  ssr: false,
  head: () => ({ meta: [{ title: "Testes A/B | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Testes A/B | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ABTests,
});
