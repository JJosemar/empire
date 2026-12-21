import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Link2, Search, User, Facebook, Webhook, Globe, CheckCircle, XCircle, CreditCard, Wallet, Building } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import paypayLogoAsset from "@/assets/paypay.webp.asset.json";
const paypayLogo = paypayLogoAsset.url;
import ekwanzaLogoAsset from "@/assets/e-kwanza.webp.asset.json";
const ekwanzaLogo = ekwanzaLogoAsset.url;
import clickpayLogoAsset from "@/assets/clickpay-logo.webp.asset.json";
const clickpayLogo = clickpayLogoAsset.url;
import { FileCode } from "lucide-react";
import IntegrationDocsContent from "@/components/admin/IntegrationDocsContent";

interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
}

const AdminIntegrations = () => {
  const [pixels, setPixels] = useState<any[]>([]);
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [utmify, setUtmify] = useState<any[]>([]);
  const [clickpay, setClickpay] = useState<any[]>([]);
  const [gateways, setGateways] = useState<any[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetchIntegrations();
  }, []);

  const fetchIntegrations = async () => {
    try {
      // First, fetch all profiles
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, full_name, email');

      // Create a map of profiles by user_id
      const profilesMap: Record<string, Profile> = {};
      (profilesData || []).forEach((profile) => {
        profilesMap[profile.id] = profile;
      });
      setProfiles(profilesMap);

      // Then fetch all integrations
      const [pixelsResult, webhooksResult, utmifyResult, clickpayResult, gatewaysResult] = await Promise.all([
        supabase
          .from('facebook_pixels')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('webhooks')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('utmify_integration')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('clickpay_config')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('gateway_configs')
          .select('*')
          .order('created_at', { ascending: false })
      ]);

      setPixels(pixelsResult.data || []);
      setWebhooks(webhooksResult.data || []);
      setUtmify(utmifyResult.data || []);
      setClickpay(clickpayResult.data || []);
      setGateways(gatewaysResult.data || []);
    } catch (error) {
      console.error('Error fetching integrations:', error);
    } finally {
      setLoading(false);
    }
  };

  const getProfileName = (userId: string) => {
    const profile = profiles[userId];
    return profile?.full_name || profile?.email || 'Desconhecido';
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('pt-BR');
  };

  const filteredPixels = pixels.filter(p =>
    p.name?.toLowerCase().includes(search.toLowerCase()) ||
    p.pixel_id?.toLowerCase().includes(search.toLowerCase()) ||
    getProfileName(p.user_id).toLowerCase().includes(search.toLowerCase())
  );

  const filteredWebhooks = webhooks.filter(w =>
    w.url?.toLowerCase().includes(search.toLowerCase()) ||
    w.event_type?.toLowerCase().includes(search.toLowerCase()) ||
    getProfileName(w.user_id).toLowerCase().includes(search.toLowerCase())
  );

  const filteredUtmify = utmify.filter(u =>
    u.utmify_id?.toLowerCase().includes(search.toLowerCase()) ||
    getProfileName(u.user_id).toLowerCase().includes(search.toLowerCase())
  );

  const filteredClickpay = clickpay.filter(c =>
    c.api_key?.toLowerCase().includes(search.toLowerCase()) ||
    getProfileName(c.user_id).toLowerCase().includes(search.toLowerCase())
  );

  const filteredGateways = gateways.filter(g =>
    g.gateway_id?.toLowerCase().includes(search.toLowerCase()) ||
    g.entity?.toLowerCase().includes(search.toLowerCase()) ||
    getProfileName(g.user_id).toLowerCase().includes(search.toLowerCase())
  );

  // Separate PayPay and É-Kwanza from gateways
  const paypayGateways = filteredGateways.filter(g => g.gateway_id === 'paypay');
  const ekwanzaGateways = filteredGateways.filter(g => g.gateway_id === 'ekwanza');

  const stats = {
    totalPixels: pixels.length,
    activePixels: pixels.filter(p => p.active).length,
    pixelsWithCAPI: pixels.filter(p => p.access_token).length,
    totalWebhooks: webhooks.length,
    activeWebhooks: webhooks.filter(w => w.active).length,
    totalUtmify: utmify.length,
    connectedUtmify: utmify.filter(u => u.connected).length,
    totalClickpay: clickpay.length,
    activeClickpay: clickpay.filter(c => c.active).length,
    totalPaypay: gateways.filter(g => g.gateway_id === 'paypay').length,
    activePaypay: gateways.filter(g => g.gateway_id === 'paypay' && g.active).length,
    totalEkwanza: gateways.filter(g => g.gateway_id === 'ekwanza').length,
    activeEkwanza: gateways.filter(g => g.gateway_id === 'ekwanza' && g.active).length,
    totalGateways: gateways.length,
    activeGateways: gateways.filter(g => g.active).length
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-empire-gold to-empire-gold-light flex items-center justify-center shadow-lg">
            <Link2 className="h-6 w-6 text-empire-black" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-foreground">Todas as Integrações</h1>
            <p className="text-muted-foreground text-sm mt-1">Monitore todas as integrações da plataforma</p>
          </div>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar integrações..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10 empire-input"
          />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
        <Card className="empire-card border-blue-500/30">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-blue-500/20 flex items-center justify-center">
              <Facebook className="h-5 w-5 text-blue-400" />
            </div>
            <div>
              <p className="text-blue-400 text-sm">Pixels</p>
              <p className="text-xl font-bold text-foreground">{stats.activePixels}/{stats.totalPixels}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="empire-card border-empire-gold/30">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-empire-gold/20 flex items-center justify-center">
              <Facebook className="h-5 w-5 text-empire-gold" />
            </div>
            <div>
              <p className="text-empire-gold text-sm">Com CAPI</p>
              <p className="text-xl font-bold text-foreground">{stats.pixelsWithCAPI}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="empire-card border-orange-500/30">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-orange-500/20 flex items-center justify-center">
              <Webhook className="h-5 w-5 text-orange-400" />
            </div>
            <div>
              <p className="text-orange-400 text-sm">Webhooks</p>
              <p className="text-xl font-bold text-foreground">{stats.activeWebhooks}/{stats.totalWebhooks}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="empire-card border-emerald-500/30">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-emerald-500/20 flex items-center justify-center">
              <Globe className="h-5 w-5 text-emerald-400" />
            </div>
            <div>
              <p className="text-emerald-400 text-sm">UTMIFY</p>
              <p className="text-xl font-bold text-foreground">{stats.connectedUtmify}/{stats.totalUtmify}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="empire-card border-cyan-500/30">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-cyan-500/20 flex items-center justify-center overflow-hidden">
              <img src={clickpayLogo} alt="ClickPay" className="h-8 w-8 object-contain" />
            </div>
            <div>
              <p className="text-cyan-400 text-sm">ClickPay</p>
              <p className="text-xl font-bold text-foreground">{stats.activeClickpay}/{stats.totalClickpay}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="empire-card border-green-500/30">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-green-500/20 flex items-center justify-center overflow-hidden">
              <img src={paypayLogo} alt="PayPay" className="h-7 w-7 object-contain" />
            </div>
            <div>
              <p className="text-green-400 text-sm">PayPay</p>
              <p className="text-xl font-bold text-foreground">{stats.activePaypay}/{stats.totalPaypay}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="empire-card border-purple-500/30">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-purple-500/20 flex items-center justify-center overflow-hidden">
              <img src={ekwanzaLogo} alt="É-Kwanza" className="h-7 w-7 object-contain" />
            </div>
            <div>
              <p className="text-purple-400 text-sm">É-Kwanza</p>
              <p className="text-xl font-bold text-foreground">{stats.activeEkwanza}/{stats.totalEkwanza}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs defaultValue="pixels" className="space-y-6">
        <TabsList className="bg-secondary border border-border flex-wrap h-auto gap-1 p-1">
          <TabsTrigger value="pixels" className="data-[state=active]:bg-empire-gold data-[state=active]:text-empire-black">
            <Facebook className="h-4 w-4 mr-2" />
            Pixels ({filteredPixels.length})
          </TabsTrigger>
          <TabsTrigger value="webhooks" className="data-[state=active]:bg-empire-gold data-[state=active]:text-empire-black">
            <Webhook className="h-4 w-4 mr-2" />
            Webhooks ({filteredWebhooks.length})
          </TabsTrigger>
          <TabsTrigger value="utmify" className="data-[state=active]:bg-empire-gold data-[state=active]:text-empire-black">
            <Globe className="h-4 w-4 mr-2" />
            UTMIFY ({filteredUtmify.length})
          </TabsTrigger>
          <TabsTrigger value="clickpay" className="data-[state=active]:bg-empire-gold data-[state=active]:text-empire-black">
            <CreditCard className="h-4 w-4 mr-2" />
            ClickPay ({filteredClickpay.length})
          </TabsTrigger>
          <TabsTrigger value="paypay" className="data-[state=active]:bg-empire-gold data-[state=active]:text-empire-black">
            <Wallet className="h-4 w-4 mr-2" />
            PayPay ({paypayGateways.length})
          </TabsTrigger>
          <TabsTrigger value="ekwanza" className="data-[state=active]:bg-empire-gold data-[state=active]:text-empire-black">
            <Building className="h-4 w-4 mr-2" />
            É-Kwanza ({ekwanzaGateways.length})
          </TabsTrigger>
          <TabsTrigger value="gateways" className="data-[state=active]:bg-empire-gold data-[state=active]:text-empire-black">
            <CreditCard className="h-4 w-4 mr-2" />
            Gateways ({filteredGateways.length})
          </TabsTrigger>
          <TabsTrigger value="docs" className="data-[state=active]:bg-empire-gold data-[state=active]:text-empire-black">
            <FileCode className="h-4 w-4 mr-2" />
            Documentação
          </TabsTrigger>
        </TabsList>

        {/* Pixels Tab */}
        <TabsContent value="pixels">
          <Card className="empire-card">
            <CardHeader>
              <CardTitle className="text-foreground">Facebook Pixels</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full bg-muted" />
                  ))}
                </div>
              ) : filteredPixels.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">Nenhum pixel encontrado</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground">Nome</TableHead>
                        <TableHead className="text-muted-foreground">Pixel ID</TableHead>
                        <TableHead className="text-muted-foreground">Proprietário</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                        <TableHead className="text-muted-foreground">CAPI</TableHead>
                        <TableHead className="text-muted-foreground">Criado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredPixels.map((pixel) => (
                        <TableRow key={pixel.id} className="border-border/50 hover:bg-secondary/50">
                          <TableCell className="text-foreground font-medium">
                            {pixel.name || 'Sem nome'}
                          </TableCell>
                          <TableCell className="text-muted-foreground font-mono text-sm">
                            {pixel.pixel_id}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="border-border text-muted-foreground">
                              <User className="h-3 w-3 mr-1" />
                              {getProfileName(pixel.user_id)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={pixel.active 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }>
                              {pixel.active ? <CheckCircle className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
                              {pixel.active ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={pixel.access_token 
                              ? 'bg-empire-gold/20 text-empire-gold border border-empire-gold/30' 
                              : 'bg-muted text-muted-foreground border border-border'
                            }>
                              {pixel.access_token ? 'Configurado' : 'Não'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {formatDate(pixel.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Webhooks Tab */}
        <TabsContent value="webhooks">
          <Card className="empire-card">
            <CardHeader>
              <CardTitle className="text-foreground">Webhooks</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full bg-muted" />
                  ))}
                </div>
              ) : filteredWebhooks.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">Nenhum webhook encontrado</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground">URL</TableHead>
                        <TableHead className="text-muted-foreground">Evento</TableHead>
                        <TableHead className="text-muted-foreground">Proprietário</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                        <TableHead className="text-muted-foreground">Último Disparo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredWebhooks.map((webhook) => (
                        <TableRow key={webhook.id} className="border-border/50 hover:bg-secondary/50">
                          <TableCell className="text-muted-foreground text-sm max-w-xs truncate">
                            {webhook.url}
                          </TableCell>
                          <TableCell>
                            <Badge className="bg-blue-500/20 text-blue-400 border border-blue-500/30">
                              {webhook.event_type}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="border-border text-muted-foreground">
                              <User className="h-3 w-3 mr-1" />
                              {getProfileName(webhook.user_id)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={webhook.active 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }>
                              {webhook.active ? <CheckCircle className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
                              {webhook.active ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {formatDate(webhook.last_triggered)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* UTMIFY Tab */}
        <TabsContent value="utmify">
          <Card className="empire-card">
            <CardHeader>
              <CardTitle className="text-foreground">Integrações UTMIFY</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  {[...Array(3)].map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full bg-muted" />
                  ))}
                </div>
              ) : filteredUtmify.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">Nenhuma integração UTMIFY encontrada</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground">UTMIFY ID</TableHead>
                        <TableHead className="text-muted-foreground">Proprietário</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                        <TableHead className="text-muted-foreground">Última Sincronização</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredUtmify.map((integration) => (
                        <TableRow key={integration.id} className="border-border/50 hover:bg-secondary/50">
                          <TableCell className="text-foreground font-mono">
                            {integration.utmify_id}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="border-border text-muted-foreground">
                              <User className="h-3 w-3 mr-1" />
                              {getProfileName(integration.user_id)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={integration.connected 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }>
                              {integration.connected ? <CheckCircle className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
                              {integration.connected ? 'Conectado' : 'Desconectado'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {formatDate(integration.last_sync)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ClickPay Tab */}
        <TabsContent value="clickpay">
          <Card className="empire-card">
            <CardHeader className="flex flex-row items-center gap-3">
              <img src={clickpayLogo} alt="ClickPay" className="h-8 w-8 object-contain" />
              <CardTitle className="text-foreground">Integrações ClickPay</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  {[...Array(3)].map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full bg-muted" />
                  ))}
                </div>
              ) : filteredClickpay.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">Nenhuma integração ClickPay encontrada</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground">API Key</TableHead>
                        <TableHead className="text-muted-foreground">Proprietário</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                        <TableHead className="text-muted-foreground">Webhook Secret</TableHead>
                        <TableHead className="text-muted-foreground">Última Sincronização</TableHead>
                        <TableHead className="text-muted-foreground">Criado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredClickpay.map((config) => (
                        <TableRow key={config.id} className="border-border/50 hover:bg-secondary/50">
                          <TableCell className="text-foreground font-mono text-sm">
                            {config.api_key?.slice(0, 12)}...
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="border-border text-muted-foreground">
                              <User className="h-3 w-3 mr-1" />
                              {getProfileName(config.user_id)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={config.active 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }>
                              {config.active ? <CheckCircle className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
                              {config.active ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={config.webhook_secret 
                              ? 'bg-empire-gold/20 text-empire-gold border border-empire-gold/30' 
                              : 'bg-muted text-muted-foreground border border-border'
                            }>
                              {config.webhook_secret ? 'Configurado' : 'Não'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {formatDate(config.last_sync)}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {formatDate(config.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* PayPay Tab */}
        <TabsContent value="paypay">
          <Card className="empire-card">
            <CardHeader className="flex flex-row items-center gap-3">
              <img src={paypayLogo} alt="PayPay" className="h-8 w-8 object-contain" />
              <CardTitle className="text-foreground">Integrações PayPay</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  {[...Array(3)].map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full bg-muted" />
                  ))}
                </div>
              ) : paypayGateways.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">Nenhuma integração PayPay encontrada</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground">Entidade</TableHead>
                        <TableHead className="text-muted-foreground">Referência</TableHead>
                        <TableHead className="text-muted-foreground">Proprietário</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                        <TableHead className="text-muted-foreground">Criado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paypayGateways.map((gateway) => (
                        <TableRow key={gateway.id} className="border-border/50 hover:bg-secondary/50">
                          <TableCell className="text-foreground font-mono">
                            {gateway.entity}
                          </TableCell>
                          <TableCell className="text-muted-foreground font-mono text-sm">
                            {gateway.reference}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="border-border text-muted-foreground">
                              <User className="h-3 w-3 mr-1" />
                              {getProfileName(gateway.user_id)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={gateway.active 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }>
                              {gateway.active ? <CheckCircle className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
                              {gateway.active ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {formatDate(gateway.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* É-Kwanza Tab */}
        <TabsContent value="ekwanza">
          <Card className="empire-card">
            <CardHeader className="flex flex-row items-center gap-3">
              <img src={ekwanzaLogo} alt="É-Kwanza" className="h-8 w-8 object-contain" />
              <CardTitle className="text-foreground">Integrações É-Kwanza</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  {[...Array(3)].map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full bg-muted" />
                  ))}
                </div>
              ) : ekwanzaGateways.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">Nenhuma integração É-Kwanza encontrada</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground">Entidade</TableHead>
                        <TableHead className="text-muted-foreground">Referência</TableHead>
                        <TableHead className="text-muted-foreground">Proprietário</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                        <TableHead className="text-muted-foreground">Criado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {ekwanzaGateways.map((gateway) => (
                        <TableRow key={gateway.id} className="border-border/50 hover:bg-secondary/50">
                          <TableCell className="text-foreground font-mono">
                            {gateway.entity}
                          </TableCell>
                          <TableCell className="text-muted-foreground font-mono text-sm">
                            {gateway.reference}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="border-border text-muted-foreground">
                              <User className="h-3 w-3 mr-1" />
                              {getProfileName(gateway.user_id)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={gateway.active 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }>
                              {gateway.active ? <CheckCircle className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
                              {gateway.active ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {formatDate(gateway.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* All Gateways Tab */}
        <TabsContent value="gateways">
          <Card className="empire-card">
            <CardHeader>
              <CardTitle className="text-foreground">Todas as Configurações de Gateway</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="h-16 w-full bg-muted" />
                  ))}
                </div>
              ) : filteredGateways.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">Nenhuma configuração de gateway encontrada</p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground">Gateway</TableHead>
                        <TableHead className="text-muted-foreground">Entidade</TableHead>
                        <TableHead className="text-muted-foreground">Referência</TableHead>
                        <TableHead className="text-muted-foreground">Proprietário</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                        <TableHead className="text-muted-foreground">Criado</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredGateways.map((gateway) => (
                        <TableRow key={gateway.id} className="border-border/50 hover:bg-secondary/50">
                          <TableCell>
                            <Badge className="bg-empire-gold/20 text-empire-gold border border-empire-gold/30 capitalize">
                              {gateway.gateway_id}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-foreground font-mono">
                            {gateway.entity}
                          </TableCell>
                          <TableCell className="text-muted-foreground font-mono text-sm">
                            {gateway.reference}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="border-border text-muted-foreground">
                              <User className="h-3 w-3 mr-1" />
                              {getProfileName(gateway.user_id)}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge className={gateway.active 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }>
                              {gateway.active ? <CheckCircle className="h-3 w-3 mr-1" /> : <XCircle className="h-3 w-3 mr-1" />}
                              {gateway.active ? 'Ativo' : 'Inativo'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {formatDate(gateway.created_at)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Documentação Tab */}
        <TabsContent value="docs">
          <IntegrationDocsContent />
        </TabsContent>
      </Tabs>
    </div>
  );
};

export default AdminIntegrations;

export const Route = createFileRoute("/_authenticated/admin/integracoes")({
  ssr: false,
  head: () => ({ meta: [{ title: "Administração — Integracoes | Empire Checkout" }, { name: "description", content: "Empire Checkout — gestão de checkouts, vendas e pagamentos." }, { property: "og:title", content: "Administração — Integracoes | Empire Checkout" }, { property: "og:description", content: "Gestão de checkouts, vendas e pagamentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminIntegrations,
});
