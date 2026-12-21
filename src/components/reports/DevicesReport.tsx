import { useMemo , memo} from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from "recharts";
import { Smartphone, Monitor, Tablet } from "lucide-react";

interface DevicesReportProps {
  accesses: any[];
  receipts: any[];
}

const detectDevice = (userAgent: string | null) => {
  if (!userAgent) return 'Desktop';
  
  const ua = userAgent.toLowerCase();
  
  if (ua.includes('ipad') || 
      (ua.includes('android') && !ua.includes('mobile')) ||
      ua.includes('tablet')) {
    return 'Tablet';
  }
  
  if (ua.includes('mobile') || 
      ua.includes('iphone') || 
      ua.includes('ipod') ||
      ua.includes('android') ||
      ua.includes('webos') ||
      ua.includes('blackberry') ||
      ua.includes('windows phone')) {
    return 'Mobile';
  }
  
  return 'Desktop';
};

const detectOS = (userAgent: string | null) => {
  if (!userAgent) return 'Outro';
  
  const ua = userAgent.toLowerCase();
  
  if (ua.includes('windows')) return 'Windows';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'macOS';
  if (ua.includes('iphone') || ua.includes('ipad')) return 'iOS';
  if (ua.includes('android')) return 'Android';
  if (ua.includes('linux')) return 'Linux';
  
  return 'Outro';
};

const COLORS = ['#D4AF37', '#B8941F', '#9A7E1A', '#7D6615', '#604E10'];

const DevicesReportInner = ({ accesses, receipts }: DevicesReportProps) => {
  const deviceStats = useMemo(() => {
    // Count devices from accesses
    const deviceCounts: Record<string, number> = {};
    const osCounts: Record<string, number> = {};
    
    accesses.forEach(access => {
      const device = detectDevice(access.user_agent);
      const os = detectOS(access.user_agent);
      deviceCounts[device] = (deviceCounts[device] || 0) + 1;
      osCounts[os] = (osCounts[os] || 0) + 1;
    });

    // Count validated sales per device (estimate from receipts)
    const validatedReceipts = receipts.filter(r => r.status === 'validated' || r.status === 'approved');
    
    const totalAccesses = accesses.length;
    const totalValidated = validatedReceipts.length;

    // Calculate conversion rates per device
    const deviceData = Object.entries(deviceCounts).map(([device, count]) => {
      // Estimate sales per device proportionally (since we don't have device data on receipts)
      const estimatedSales = totalAccesses > 0 ? Math.round((count / totalAccesses) * totalValidated) : 0;
      const conversionRate = count > 0 ? (estimatedSales / count) * 100 : 0;
      
      return {
        name: device,
        acessos: count,
        vendas: estimatedSales,
        conversao: conversionRate,
        percentage: totalAccesses > 0 ? (count / totalAccesses) * 100 : 0
      };
    }).sort((a, b) => b.acessos - a.acessos);

    const osData = Object.entries(osCounts).map(([os, count]) => ({
      name: os,
      value: count,
      percentage: totalAccesses > 0 ? (count / totalAccesses) * 100 : 0
    })).sort((a, b) => b.value - a.value);

    return { deviceData, osData, totalAccesses };
  }, [accesses, receipts]);

  const getDeviceIcon = (device: string) => {
    switch (device) {
      case 'Mobile': return <Smartphone className="w-5 h-5" />;
      case 'Desktop': return <Monitor className="w-5 h-5" />;
      case 'Tablet': return <Tablet className="w-5 h-5" />;
      default: return <Monitor className="w-5 h-5" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Device Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {deviceStats.deviceData.map((device, index) => (
          <Card key={device.name} className="empire-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-empire-gold flex items-center gap-2">
                {getDeviceIcon(device.name)}
                {device.name}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Acessos</span>
                  <span className="font-bold text-empire-gold">{device.acessos}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">% do Total</span>
                  <span className="font-medium">{device.percentage.toFixed(1)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-muted-foreground">Vendas Est.</span>
                  <span className="font-medium text-success">{device.vendas}</span>
                </div>
                <div className="h-2 bg-muted rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-empire-gold transition-all"
                    style={{ width: `${device.percentage}%` }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Device Distribution Pie */}
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="text-empire-gold">Distribuição por Dispositivo</CardTitle>
            <CardDescription>Proporção de acessos por tipo de dispositivo</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie
                  data={deviceStats.deviceData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percentage }) => `${name}: ${percentage.toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="acessos"
                >
                  {deviceStats.deviceData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--card))', 
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* OS Distribution */}
        <Card className="empire-card">
          <CardHeader>
            <CardTitle className="text-empire-gold">Sistema Operacional</CardTitle>
            <CardDescription>Acessos por sistema operacional</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={deviceStats.osData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" />
                <YAxis dataKey="name" type="category" width={80} stroke="hsl(var(--muted-foreground))" />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--card))', 
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px'
                  }}
                />
                <Bar dataKey="value" fill="hsl(var(--empire-gold))" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Device Conversion Comparison */}
      <Card className="empire-card">
        <CardHeader>
          <CardTitle className="text-empire-gold">Acessos vs Vendas por Dispositivo</CardTitle>
          <CardDescription>Comparativo de performance por tipo de dispositivo</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={deviceStats.deviceData}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" />
              <YAxis stroke="hsl(var(--muted-foreground))" />
              <Tooltip 
                contentStyle={{ 
                  backgroundColor: 'hsl(var(--card))', 
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '8px'
                }}
              />
              <Bar dataKey="acessos" fill="hsl(var(--empire-gold))" name="Acessos" />
              <Bar dataKey="vendas" fill="hsl(var(--success))" name="Vendas" />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
    </div>
  );
};

export const DevicesReport = memo(DevicesReportInner);
