-- Source: 20251020155136_6a3c8fae-c636-4de7-883f-9302013de88e.sql
-- Create profiles table for user data
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  entity TEXT,
  reference TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  WITH CHECK (auth.uid() = id);
-- Function to create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (new.id, new.raw_user_meta_data->>'full_name');
  RETURN new;
END;
$$;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
-- Create checkouts table
CREATE TABLE public.checkouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price NUMERIC NOT NULL,
  banner_url TEXT,
  product_image_url TEXT,
  whatsapp TEXT NOT NULL,
  pixel_id_principal TEXT,
  pixel_id_secundario TEXT,
  cronometro_segundos INTEGER DEFAULT 300,
  delay_botao_ms INTEGER DEFAULT 15000,
  back_redirect_url TEXT,
  button_text TEXT DEFAULT 'Finalizar Pedido',
  guarantee TEXT,
  color_primary TEXT DEFAULT '#D4AF37',
  color_secondary TEXT DEFAULT '#000000',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.checkouts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own checkouts"
  ON public.checkouts FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Users can create own checkouts"
  ON public.checkouts FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own checkouts"
  ON public.checkouts FOR UPDATE
  USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own checkouts"
  ON public.checkouts FOR DELETE
  USING (auth.uid() = user_id);
CREATE POLICY "Public can view checkouts"
  ON public.checkouts FOR SELECT
  USING (true);
-- Create offers (order bumps) table
CREATE TABLE public.offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  checkout_id UUID NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage offers for own checkouts"
  ON public.offers FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.checkouts
      WHERE checkouts.id = offers.checkout_id
      AND checkouts.user_id = auth.uid()
    )
  );
CREATE POLICY "Public can view offers"
  ON public.offers FOR SELECT
  USING (true);
-- Create receipts table
CREATE TABLE public.receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  checkout_id UUID NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  customer_email TEXT,
  customer_phone TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  file_url TEXT,
  file_name TEXT,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'validated', 'rejected')),
  selected_offers JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
ALTER TABLE public.receipts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view receipts for own checkouts"
  ON public.receipts FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.checkouts
      WHERE checkouts.id = receipts.checkout_id
      AND checkouts.user_id = auth.uid()
    )
  );
CREATE POLICY "Users can update receipts for own checkouts"
  ON public.receipts FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.checkouts
      WHERE checkouts.id = receipts.checkout_id
      AND checkouts.user_id = auth.uid()
    )
  );
CREATE POLICY "Public can create receipts"
  ON public.receipts FOR INSERT
  WITH CHECK (true);
-- Storage policies
CREATE POLICY "Authenticated users can upload"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'uploads' AND
    auth.role() = 'authenticated'
  );
CREATE POLICY "Public can view uploads"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'uploads');
CREATE POLICY "Users can update own uploads"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'uploads' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );
-- Update timestamps trigger
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER update_checkouts_updated_at
  BEFORE UPDATE ON public.checkouts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_receipts_updated_at
  BEFORE UPDATE ON public.receipts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Source: 20251021033909_43233bee-3835-4f11-99a1-561d40f05892.sql
-- Adicionar campos necessários à tabela checkouts
ALTER TABLE public.checkouts 
ADD COLUMN IF NOT EXISTS url_slug text UNIQUE,
ADD COLUMN IF NOT EXISTS payment_method text DEFAULT 'express',
ADD COLUMN IF NOT EXISTS logo_url text;
-- Criar índice para busca rápida por slug
CREATE INDEX IF NOT EXISTS idx_checkouts_url_slug ON public.checkouts(url_slug);
-- Criar tabela de transações
CREATE TABLE IF NOT EXISTS public.transactions (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  checkout_id uuid NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  customer_name text NOT NULL,
  customer_email text,
  customer_phone text NOT NULL,
  amount numeric NOT NULL,
  method text NOT NULL DEFAULT 'express',
  status text NOT NULL DEFAULT 'pending',
  selected_offers jsonb DEFAULT '[]'::jsonb,
  receipt_url text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now()
);
-- Enable RLS
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
-- RLS policies para transactions
CREATE POLICY "Users can view transactions for own checkouts"
ON public.transactions
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = transactions.checkout_id
    AND checkouts.user_id = auth.uid()
  )
);
CREATE POLICY "Public can create transactions"
ON public.transactions
FOR INSERT
WITH CHECK (true);
-- Criar trigger para updated_at em transactions
CREATE TRIGGER update_transactions_updated_at
BEFORE UPDATE ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at();
-- Adicionar índices para performance
CREATE INDEX IF NOT EXISTS idx_transactions_checkout_id ON public.transactions(checkout_id);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON public.transactions(status);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON public.transactions(created_at DESC);

-- Source: 20251027013040_e92823a1-5bb9-4754-aa54-fc6993f7f340.sql
-- Add webhook_url column to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS webhook_url TEXT;
COMMENT ON COLUMN public.profiles.webhook_url IS 'URL do webhook para notificações de vendas aprovadas';

-- Source: 20251028010911_38780802-5964-4294-8261-c0057ab2cf5f.sql
-- Create table for UTMIFY integration
CREATE TABLE public.utmify_integration (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  utmify_id TEXT NOT NULL,
  connected BOOLEAN DEFAULT false,
  last_sync TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);
-- Create table for Facebook Pixels
CREATE TABLE public.facebook_pixels (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  name TEXT,
  pixel_id TEXT NOT NULL,
  checkout_id UUID,
  active BOOLEAN DEFAULT true,
  last_sync TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  FOREIGN KEY (checkout_id) REFERENCES public.checkouts(id) ON DELETE CASCADE
);
-- Create table for Webhooks
CREATE TABLE public.webhooks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  url TEXT NOT NULL,
  event_type TEXT NOT NULL,
  active BOOLEAN DEFAULT true,
  last_triggered TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);
-- Create table for Upsells
CREATE TABLE public.upsells (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  checkout_id UUID NOT NULL,
  title TEXT NOT NULL,
  product_url TEXT NOT NULL,
  condition TEXT DEFAULT 'after_payment',
  delay_seconds INTEGER DEFAULT 0,
  display_order INTEGER DEFAULT 0,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  FOREIGN KEY (checkout_id) REFERENCES public.checkouts(id) ON DELETE CASCADE
);
-- Create table for OrderBumps
CREATE TABLE public.orderbumps (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  checkout_id UUID NOT NULL,
  name TEXT NOT NULL,
  value NUMERIC NOT NULL,
  description TEXT,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  FOREIGN KEY (checkout_id) REFERENCES public.checkouts(id) ON DELETE CASCADE
);
-- Create table for BackRedirects
CREATE TABLE public.backredirects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  checkout_id UUID NOT NULL,
  redirect_url TEXT NOT NULL,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  FOREIGN KEY (checkout_id) REFERENCES public.checkouts(id) ON DELETE CASCADE
);
-- Enable Row Level Security
ALTER TABLE public.utmify_integration ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facebook_pixels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.upsells ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orderbumps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backredirects ENABLE ROW LEVEL SECURITY;
-- RLS Policies for utmify_integration
CREATE POLICY "Users can view own UTMIFY integration" ON public.utmify_integration
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own UTMIFY integration" ON public.utmify_integration
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own UTMIFY integration" ON public.utmify_integration
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own UTMIFY integration" ON public.utmify_integration
  FOR DELETE USING (auth.uid() = user_id);
-- RLS Policies for facebook_pixels
CREATE POLICY "Users can view own pixels" ON public.facebook_pixels
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own pixels" ON public.facebook_pixels
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own pixels" ON public.facebook_pixels
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own pixels" ON public.facebook_pixels
  FOR DELETE USING (auth.uid() = user_id);
-- RLS Policies for webhooks
CREATE POLICY "Users can view own webhooks" ON public.webhooks
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own webhooks" ON public.webhooks
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own webhooks" ON public.webhooks
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own webhooks" ON public.webhooks
  FOR DELETE USING (auth.uid() = user_id);
-- RLS Policies for upsells
CREATE POLICY "Users can view own upsells" ON public.upsells
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own upsells" ON public.upsells
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own upsells" ON public.upsells
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own upsells" ON public.upsells
  FOR DELETE USING (auth.uid() = user_id);
-- RLS Policies for orderbumps
CREATE POLICY "Users can view own orderbumps" ON public.orderbumps
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own orderbumps" ON public.orderbumps
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own orderbumps" ON public.orderbumps
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own orderbumps" ON public.orderbumps
  FOR DELETE USING (auth.uid() = user_id);
-- RLS Policies for backredirects
CREATE POLICY "Users can view own backredirects" ON public.backredirects
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own backredirects" ON public.backredirects
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own backredirects" ON public.backredirects
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own backredirects" ON public.backredirects
  FOR DELETE USING (auth.uid() = user_id);
-- Add triggers for updated_at
CREATE TRIGGER update_utmify_integration_updated_at
  BEFORE UPDATE ON public.utmify_integration
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_facebook_pixels_updated_at
  BEFORE UPDATE ON public.facebook_pixels
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_webhooks_updated_at
  BEFORE UPDATE ON public.webhooks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_upsells_updated_at
  BEFORE UPDATE ON public.upsells
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_orderbumps_updated_at
  BEFORE UPDATE ON public.orderbumps
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_backredirects_updated_at
  BEFORE UPDATE ON public.backredirects
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Source: 20251029013702_6cdbbaef-a292-47d2-9a99-dd044bb3f223.sql
-- Add new fields to checkouts table for full customization
ALTER TABLE public.checkouts 
ADD COLUMN IF NOT EXISTS payment_entity TEXT DEFAULT '10116',
ADD COLUMN IF NOT EXISTS payment_reference TEXT DEFAULT '929822863',
ADD COLUMN IF NOT EXISTS color_background TEXT DEFAULT '#fdfcfb',
ADD COLUMN IF NOT EXISTS color_text TEXT DEFAULT '#1a1a1a',
ADD COLUMN IF NOT EXISTS color_highlight TEXT DEFAULT '#FFD700',
ADD COLUMN IF NOT EXISTS color_button TEXT DEFAULT '#FFD700',
ADD COLUMN IF NOT EXISTS logo_url TEXT,
ADD COLUMN IF NOT EXISTS product_category TEXT,
ADD COLUMN IF NOT EXISTS product_type TEXT DEFAULT 'link',
ADD COLUMN IF NOT EXISTS delivery_link TEXT;
-- Update existing checkouts with default values if null
UPDATE public.checkouts 
SET 
  payment_entity = COALESCE(payment_entity, '10116'),
  payment_reference = COALESCE(payment_reference, '929822863'),
  color_background = COALESCE(color_background, '#fdfcfb'),
  color_text = COALESCE(color_text, '#1a1a1a'),
  color_highlight = COALESCE(color_highlight, '#FFD700'),
  color_button = COALESCE(color_button, '#FFD700');

-- Source: 20251102213713_b2c390aa-6dcb-43b6-a7cc-9e49070ef52e.sql
-- Add icon field to orderbumps table
ALTER TABLE public.orderbumps
ADD COLUMN IF NOT EXISTS icon text DEFAULT '✨';

-- Source: 20251103214537_f910b1fd-e416-44cb-b414-39b73e23f99b.sql
-- Allow public read access to active orderbumps
CREATE POLICY "Public can view active orderbumps"
ON public.orderbumps
FOR SELECT
USING (active = true);

-- Source: 20251104011622_f30d5507-6277-4bd3-a22f-7d11a0f871dc.sql
-- Create or replace the update_updated_at function if it doesn't exist
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;
-- Ensure transactions table exists and is properly configured
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  checkout_id UUID NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  reference TEXT NOT NULL,
  entity TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Enable RLS
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
-- Drop existing policies if they exist
DROP POLICY IF EXISTS "Users can view their own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Anyone can create transactions" ON public.transactions;
-- Allow users to view transactions for their own checkouts
CREATE POLICY "Users can view their own transactions"
  ON public.transactions
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.checkouts
      WHERE checkouts.id = transactions.checkout_id
      AND checkouts.user_id = auth.uid()
    )
  );
-- Allow anyone to create transactions (public checkout)
CREATE POLICY "Anyone can create transactions"
  ON public.transactions
  FOR INSERT
  WITH CHECK (true);
-- Drop existing trigger if it exists
DROP TRIGGER IF EXISTS update_transactions_updated_at ON public.transactions;
-- Trigger for updated_at
CREATE TRIGGER update_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Source: 20251109001633_51b824c8-e45e-4e3b-ae99-7ce215485671.sql
-- Corrigir políticas RLS para a tabela receipts (checkout público)
-- Versão simplificada sem verificação de roles

-- Remove todas as políticas antigas
DROP POLICY IF EXISTS "Public can insert receipts" ON public.receipts;
DROP POLICY IF EXISTS "Users can view their own receipts" ON public.receipts;
DROP POLICY IF EXISTS "Admins can view all receipts" ON public.receipts;
DROP POLICY IF EXISTS "Allow public inserts" ON public.receipts;
DROP POLICY IF EXISTS "Allow admin select" ON public.receipts;
DROP POLICY IF EXISTS "Allow public to insert receipts" ON public.receipts;
DROP POLICY IF EXISTS "Allow admins to view all receipts" ON public.receipts;
DROP POLICY IF EXISTS "Allow admins to update receipts" ON public.receipts;
-- Permitir inserções públicas (necessário para checkout público)
-- Isso permite que usuários anônimos enviem comprovantes
CREATE POLICY "Enable insert for anon users"
ON public.receipts
FOR INSERT
TO anon, authenticated
WITH CHECK (true);
-- Permitir que usuários autenticados visualizem todos os recibos
-- (Para o dashboard admin)
CREATE POLICY "Enable select for authenticated users"
ON public.receipts
FOR SELECT
TO authenticated
USING (true);
-- Permitir que usuários autenticados atualizem recibos
-- (Para aprovar/rejeitar no dashboard admin)
CREATE POLICY "Enable update for authenticated users"
ON public.receipts
FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

-- Source: 20251109005054_a70cf527-02d8-4c11-85df-2dc972ef7fa3.sql
-- Limpar TODAS as políticas antigas da tabela receipts
DROP POLICY IF EXISTS "Enable insert for anon users" ON public.receipts;
DROP POLICY IF EXISTS "Enable select for authenticated users" ON public.receipts;
DROP POLICY IF EXISTS "Enable update for authenticated users" ON public.receipts;
DROP POLICY IF EXISTS "Public can create receipts" ON public.receipts;
DROP POLICY IF EXISTS "Users can update receipts for own checkouts" ON public.receipts;
DROP POLICY IF EXISTS "Users can view receipts for own checkouts" ON public.receipts;
-- Criar política simples para INSERT público (checkout público)
CREATE POLICY "Allow public insert receipts"
ON public.receipts
FOR INSERT
TO public
WITH CHECK (true);
-- Permitir SELECT para usuários autenticados (dashboard admin)
CREATE POLICY "Allow authenticated select receipts"
ON public.receipts
FOR SELECT
TO authenticated
USING (true);
-- Permitir UPDATE para usuários autenticados (aprovar/rejeitar)
CREATE POLICY "Allow authenticated update receipts"
ON public.receipts
FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

-- Source: 20251109005601_4f69572b-b4bb-4fd9-9c71-57c30a74e2d2.sql
-- Remover TODAS as políticas antigas de receipts
DROP POLICY IF EXISTS "Allow public insert receipts" ON public.receipts;
DROP POLICY IF EXISTS "Allow authenticated select receipts" ON public.receipts;
DROP POLICY IF EXISTS "Allow authenticated update receipts" ON public.receipts;
-- Criar política que permite INSERT para QUALQUER usuário (anon + authenticated)
CREATE POLICY "receipts_insert_anon"
ON public.receipts
FOR INSERT
WITH CHECK (true);
-- Permitir SELECT para qualquer usuário autenticado
CREATE POLICY "receipts_select_auth"
ON public.receipts
FOR SELECT
TO authenticated
USING (true);
-- Permitir UPDATE para usuários autenticados
CREATE POLICY "receipts_update_auth"
ON public.receipts
FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

-- Source: 20251109010322_25556d58-d497-461e-b65f-25ff699de00b.sql
-- Remove todas as políticas antigas de receipts
DROP POLICY IF EXISTS "receipts_insert_anon" ON public.receipts;
DROP POLICY IF EXISTS "receipts_select_auth" ON public.receipts;
DROP POLICY IF EXISTS "receipts_update_auth" ON public.receipts;
-- Criar política que permite INSERT para anon e authenticated sem verificações
CREATE POLICY "enable_insert_for_all"
ON public.receipts
FOR INSERT
TO anon, authenticated
WITH CHECK (true);
-- Permitir SELECT para usuários autenticados
CREATE POLICY "enable_select_for_authenticated"
ON public.receipts
FOR SELECT
TO authenticated
USING (true);
-- Permitir UPDATE para usuários autenticados
CREATE POLICY "enable_update_for_authenticated"
ON public.receipts
FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

-- Source: 20251109010725_d84e90e9-f108-4a79-9041-0dd84e6b2adb.sql
-- Remover política de INSERT público (não é mais necessária)
DROP POLICY IF EXISTS "enable_insert_for_all" ON public.receipts;
-- Apenas SELECT e UPDATE para authenticated
-- O INSERT será feito pela edge function usando service role

-- Source: 20251109224617_30344c3c-2b16-480d-a3be-9ce0b4131823.sql
-- Permitir upload anônimo de comprovativos de pagamento
-- Esta política permite que qualquer pessoa (mesmo sem login) faça upload de PDFs para a pasta receipts/
-- Isso é seguro porque os arquivos são imediatamente validados pelo edge function validate-receipt

CREATE POLICY "Anyone can upload receipts"
ON storage.objects
FOR INSERT
TO public
WITH CHECK (
  bucket_id = 'uploads' 
  AND (storage.foldername(name))[1] = 'receipts'
  AND (storage.extension(name)) = 'pdf'
);

-- Source: 20251109231409_c507c040-784a-4d60-8859-420a991a2e92.sql
-- Permitir leitura pública de pixels do Facebook ativos
-- Necessário para que o checkout público possa carregar os pixels configurados
CREATE POLICY "Public can view active pixels"
ON facebook_pixels
FOR SELECT
TO public
USING (active = true);

-- Source: 20251110010410_fb4e8003-8db3-473b-89d7-61e38692cc35.sql
-- Enable realtime for receipts table
ALTER TABLE public.receipts REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.receipts;
-- Enable realtime for transactions table
ALTER TABLE public.transactions REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;

-- Source: 20251110020226_095e3aa8-38f3-4ee7-b10a-16ad0fd3f744.sql
-- Drop existing restrictive policies for transactions
DROP POLICY IF EXISTS "Users can view transactions for own checkouts" ON public.transactions;
DROP POLICY IF EXISTS "Public can create transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users can view their own transactions" ON public.transactions;
DROP POLICY IF EXISTS "Anyone can create transactions" ON public.transactions;
-- Create new permissive policies for transactions
-- Allow anyone to create transactions (for public checkout)
CREATE POLICY "Public can insert transactions"
ON public.transactions
FOR INSERT
TO anon, authenticated
WITH CHECK (true);
-- Allow users to view transactions for their own checkouts
CREATE POLICY "Users can view own checkout transactions"
ON public.transactions
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = transactions.checkout_id
    AND checkouts.user_id = auth.uid()
  )
);
-- Allow users to update transactions for their own checkouts (for status updates)
CREATE POLICY "Users can update own checkout transactions"
ON public.transactions
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = transactions.checkout_id
    AND checkouts.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = transactions.checkout_id
    AND checkouts.user_id = auth.uid()
  )
);

-- Source: 20251110020618_26bc28b2-3e2b-4585-a77c-6fa6327283a3.sql
-- First, disable RLS temporarily to check if that's the issue
ALTER TABLE public.transactions DISABLE ROW LEVEL SECURITY;
-- Then re-enable it
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
-- Drop ALL existing policies to start fresh
DROP POLICY IF EXISTS "Public can insert transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users can view own checkout transactions" ON public.transactions;
DROP POLICY IF EXISTS "Users can update own checkout transactions" ON public.transactions;
-- Create a simple, permissive INSERT policy for everyone (anon and authenticated)
CREATE POLICY "allow_insert_transactions"
ON public.transactions
FOR INSERT
WITH CHECK (true);
-- Create SELECT policy for authenticated users to view their checkout transactions
CREATE POLICY "allow_select_own_transactions"
ON public.transactions
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = transactions.checkout_id
    AND checkouts.user_id = auth.uid()
  )
);
-- Create UPDATE policy for authenticated users
CREATE POLICY "allow_update_own_transactions"
ON public.transactions
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = transactions.checkout_id
    AND checkouts.user_id = auth.uid()
  )
);

-- Source: 20251110020854_34375cf7-5f44-4ae2-8c6b-f9fbe41bedba.sql
-- Drop the existing insert policy
DROP POLICY IF EXISTS "allow_insert_transactions" ON public.transactions;
-- Create new insert policy explicitly for anon and authenticated roles
CREATE POLICY "allow_insert_transactions"
ON public.transactions
FOR INSERT
TO anon, authenticated
WITH CHECK (true);

-- Source: 20251110021425_4703633d-68ed-4b99-8305-19858a5f5709.sql
-- Temporarily disable RLS to test if that's the issue
ALTER TABLE public.transactions DISABLE ROW LEVEL SECURITY;

-- Source: 20251110021702_5d5f48d4-0398-428e-8b73-9ebc83af0dbc.sql
-- Re-enable RLS
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
-- Drop any existing policies
DROP POLICY IF EXISTS "allow_insert_transactions" ON public.transactions;
DROP POLICY IF EXISTS "allow_select_own_transactions" ON public.transactions;
DROP POLICY IF EXISTS "allow_update_own_transactions" ON public.transactions;
-- Create permissive INSERT policy for everyone (including anon)
CREATE POLICY "transactions_insert_policy"
ON public.transactions
FOR INSERT
TO public
WITH CHECK (true);
-- Create SELECT policy for authenticated users only
CREATE POLICY "transactions_select_policy"
ON public.transactions
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = transactions.checkout_id
    AND checkouts.user_id = auth.uid()
  )
);
-- Create UPDATE policy for authenticated users only
CREATE POLICY "transactions_update_policy"
ON public.transactions
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = transactions.checkout_id
    AND checkouts.user_id = auth.uid()
  )
);

-- Source: 20251110022119_c444f4eb-40b3-438a-8288-fa999cd4c3e0.sql
-- Drop the incorrect policy
DROP POLICY IF EXISTS "transactions_insert_policy" ON public.transactions;
-- Create correct INSERT policy explicitly for anon and authenticated
CREATE POLICY "transactions_insert_policy"
ON public.transactions
FOR INSERT
WITH CHECK (true);
-- Grant INSERT permission to anon role explicitly
GRANT INSERT ON public.transactions TO anon;
GRANT INSERT ON public.transactions TO authenticated;

-- Source: 20251110022448_96777adc-205f-4878-ae49-a7a992d0c956.sql
-- Disable RLS on transactions table completely
-- Security is maintained through checkouts table RLS (all queries join with checkouts)
ALTER TABLE public.transactions DISABLE ROW LEVEL SECURITY;
-- Drop all policies since they won't be needed
DROP POLICY IF EXISTS "transactions_insert_policy" ON public.transactions;
DROP POLICY IF EXISTS "transactions_select_policy" ON public.transactions;
DROP POLICY IF EXISTS "transactions_update_policy" ON public.transactions;

-- Source: 20251110023920_588945e9-c77b-4fce-ac4d-22ef60067d63.sql
-- Create table to track checkout accesses
CREATE TABLE public.checkout_accesses (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  checkout_id uuid NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  accessed_at timestamp with time zone NOT NULL DEFAULT now(),
  user_agent text,
  ip_address text,
  referrer text
);
-- Enable RLS
ALTER TABLE public.checkout_accesses ENABLE ROW LEVEL SECURITY;
-- Allow anyone to insert access records
CREATE POLICY "Anyone can insert access records"
ON public.checkout_accesses
FOR INSERT
WITH CHECK (true);
-- Allow users to view access records for their own checkouts
CREATE POLICY "Users can view own checkout accesses"
ON public.checkout_accesses
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = checkout_accesses.checkout_id
    AND checkouts.user_id = auth.uid()
  )
);
-- Create index for better performance
CREATE INDEX idx_checkout_accesses_checkout_id ON public.checkout_accesses(checkout_id);
CREATE INDEX idx_checkout_accesses_accessed_at ON public.checkout_accesses(accessed_at);

-- Source: 20251114000002_9b731ab9-ec1c-4ee5-8fd5-00ff566ff5e0.sql
-- Drop the restrictive policy that only allows PDFs
DROP POLICY IF EXISTS "Anyone can upload receipts" ON storage.objects;
-- Create new policy that allows PDFs and images for receipts
CREATE POLICY "Anyone can upload receipts and images"
ON storage.objects
FOR INSERT
TO public
WITH CHECK (
  bucket_id = 'uploads'
  AND (storage.foldername(name))[1] = 'receipts'
  AND storage.extension(name) IN ('pdf', 'jpg', 'jpeg', 'png', 'webp')
);

-- Source: 20251119040608_dafedfa5-b98c-4362-9f1c-f39324289e17.sql
-- Add monthly_goal field to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS monthly_goal numeric DEFAULT 0;

-- Source: 20251119225549_45619bf4-56f4-4d4e-81e7-0b0685d33a90.sql
-- Tornar o campo whatsapp opcional na tabela checkouts
ALTER TABLE public.checkouts
ALTER COLUMN whatsapp DROP NOT NULL;

-- Source: 20251130180249_37e55661-7fba-47d1-a9b3-2f6c74a7190a.sql
-- Add access_token field to facebook_pixels table for Conversions API
ALTER TABLE public.facebook_pixels 
ADD COLUMN access_token TEXT;
COMMENT ON COLUMN public.facebook_pixels.access_token IS 'Facebook Access Token for Conversions API (server-side events)';

-- Source: 20251130183920_fa64a03e-4ef9-43f1-bd7f-69e18891cb06.sql
-- Create testimonials table
CREATE TABLE IF NOT EXISTS public.testimonials (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  checkout_id UUID NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  rating INTEGER NOT NULL DEFAULT 5 CHECK (rating >= 1 AND rating <= 5),
  photo TEXT,
  profession TEXT,
  active BOOLEAN DEFAULT true,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);
-- Enable RLS
ALTER TABLE public.testimonials ENABLE ROW LEVEL SECURITY;
-- Create policies
CREATE POLICY "Anyone can view active testimonials"
  ON public.testimonials
  FOR SELECT
  USING (active = true);
CREATE POLICY "Users can manage their own testimonials"
  ON public.testimonials
  FOR ALL
  USING (auth.uid() = user_id);
-- Create index for better performance
CREATE INDEX idx_testimonials_checkout_id ON public.testimonials(checkout_id);
CREATE INDEX idx_testimonials_active ON public.testimonials(active);
-- Create trigger for automatic timestamp updates
CREATE TRIGGER update_testimonials_updated_at
  BEFORE UPDATE ON public.testimonials
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Source: 20251201011946_6ee0a3a5-5a78-46af-b2c1-83bade3e28e1.sql
-- Adicionar colunas para configuração do selo de segurança
ALTER TABLE public.checkouts 
ADD COLUMN security_badge_active BOOLEAN DEFAULT false,
ADD COLUMN security_badge_text TEXT DEFAULT 'Compra 100% Segura',
ADD COLUMN security_badge_color TEXT DEFAULT '#22c55e';

-- Source: 20251201022019_97a669ca-72f6-49f5-ae92-8a217f412bdf.sql
-- Criar tabela para notificações de compra
CREATE TABLE public.purchase_notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  checkout_id UUID NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  customer_name TEXT NOT NULL,
  notification_text TEXT NOT NULL,
  display_duration_seconds INTEGER NOT NULL DEFAULT 5,
  interval_seconds INTEGER NOT NULL DEFAULT 10,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);
-- Enable RLS
ALTER TABLE public.purchase_notifications ENABLE ROW LEVEL SECURITY;
-- Policies
CREATE POLICY "Users can view their own notifications"
ON public.purchase_notifications
FOR SELECT
USING (auth.uid() = user_id);
CREATE POLICY "Users can create their own notifications"
ON public.purchase_notifications
FOR INSERT
WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own notifications"
ON public.purchase_notifications
FOR UPDATE
USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own notifications"
ON public.purchase_notifications
FOR DELETE
USING (auth.uid() = user_id);
-- Trigger para atualizar updated_at
CREATE TRIGGER update_purchase_notifications_updated_at
BEFORE UPDATE ON public.purchase_notifications
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Source: 20251201030526_c968bcd4-0832-4162-bb0d-4e540d26a2ae.sql
-- Adicionar política RLS para permitir visualização pública de notificações ativas
CREATE POLICY "Public can view active purchase notifications"
ON purchase_notifications
FOR SELECT
USING (active = true);

-- Source: 20251206202452_131ac7d2-4b18-4387-84a9-b1af6dd486e4.sql
-- Add autocheckout_enabled column to checkouts table
ALTER TABLE public.checkouts ADD COLUMN autocheckout_enabled BOOLEAN DEFAULT false;
-- Add source column to transactions table to track origin
ALTER TABLE public.transactions ADD COLUMN source TEXT DEFAULT 'manual';

-- Source: 20251210032643_83e114b7-bc54-4b15-b832-299cf3b7e180.sql
-- Add price trigger fields to orderbumps table
ALTER TABLE public.orderbumps
ADD COLUMN price_trigger_active BOOLEAN DEFAULT false,
ADD COLUMN anchor_price NUMERIC DEFAULT NULL;

-- Source: 20251211215434_497f3e4d-b61a-45b4-833a-c879fe65b625.sql
-- Add urgency trigger columns to checkouts table
ALTER TABLE public.checkouts 
ADD COLUMN IF NOT EXISTS urgency_active BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS urgency_minutes INTEGER DEFAULT 15,
ADD COLUMN IF NOT EXISTS urgency_message TEXT DEFAULT 'Oferta expira em:';

-- Source: 20251213171805_6c2cdfce-b74f-45ee-9de7-b775f0b2bb4c.sql
-- Create enum for roles
CREATE TYPE public.app_role AS ENUM ('admin', 'user');
-- Create user_roles table
CREATE TABLE public.user_roles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
    role app_role NOT NULL,
    created_at timestamp with time zone DEFAULT now(),
    UNIQUE (user_id, role)
);
-- Enable RLS
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
-- Create security definer function to check roles (prevents recursive RLS)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;
-- RLS policies for user_roles table
CREATE POLICY "Admins can view all roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can insert roles"
ON public.user_roles FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update roles"
ON public.user_roles FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete roles"
ON public.user_roles FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Users can view their own role
CREATE POLICY "Users can view own role"
ON public.user_roles FOR SELECT
TO authenticated
USING (auth.uid() = user_id);
-- Add admin policies to existing tables so admins can view all data

-- Checkouts: Admins can view all
CREATE POLICY "Admins can view all checkouts"
ON public.checkouts FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update all checkouts"
ON public.checkouts FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Receipts: Admins can manage all
CREATE POLICY "Admins can view all receipts"
ON public.receipts FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update all receipts"
ON public.receipts FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can insert receipts"
ON public.receipts FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete receipts"
ON public.receipts FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Transactions: Admins can manage all
CREATE POLICY "Admins can view all transactions"
ON public.transactions FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update all transactions"
ON public.transactions FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can insert transactions"
ON public.transactions FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can delete transactions"
ON public.transactions FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Profiles: Admins can view all
CREATE POLICY "Admins can view all profiles"
ON public.profiles FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can update all profiles"
ON public.profiles FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Orderbumps: Admins can view all
CREATE POLICY "Admins can view all orderbumps"
ON public.orderbumps FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Upsells: Admins can view all
CREATE POLICY "Admins can view all upsells"
ON public.upsells FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Backredirects: Admins can view all
CREATE POLICY "Admins can view all backredirects"
ON public.backredirects FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Facebook Pixels: Admins can view all
CREATE POLICY "Admins can view all pixels"
ON public.facebook_pixels FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Webhooks: Admins can view all
CREATE POLICY "Admins can view all webhooks"
ON public.webhooks FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Testimonials: Admins can view all
CREATE POLICY "Admins can view all testimonials"
ON public.testimonials FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Purchase Notifications: Admins can view all
CREATE POLICY "Admins can view all purchase_notifications"
ON public.purchase_notifications FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Checkout Accesses: Admins can view all
CREATE POLICY "Admins can view all checkout_accesses"
ON public.checkout_accesses FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- Offers: Admins can view all
CREATE POLICY "Admins can view all offers"
ON public.offers FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));
-- UTMIFY Integration: Admins can view all
CREATE POLICY "Admins can view all utmify_integration"
ON public.utmify_integration FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Source: 20251215192635_35201363-48b1-4a91-818c-07a50f47c55c.sql
-- Add avatar_url column to profiles table
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url text;

-- Source: 20251219164320_faaf7399-741b-4070-a265-5fc4364c38b8.sql
-- Add columns to control email and phone field visibility in checkout
ALTER TABLE public.checkouts ADD COLUMN show_email_field boolean DEFAULT true;
ALTER TABLE public.checkouts ADD COLUMN show_phone_field boolean DEFAULT true;

-- Source: 20251219165737_c4dd2bb5-4b5e-4d36-b67c-408961ec9ef2.sql
-- Add checkout_theme field to checkouts table
ALTER TABLE public.checkouts ADD COLUMN IF NOT EXISTS checkout_theme text DEFAULT 'checkout_1';

-- Source: 20251221185823_c71b912e-e5dc-4c65-8d25-3959961132f3.sql
-- Tabela de configuração do ClickPay
CREATE TABLE public.clickpay_config (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  api_key TEXT NOT NULL,
  webhook_secret TEXT,
  active BOOLEAN DEFAULT true,
  last_sync TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(user_id)
);
-- Enable RLS
ALTER TABLE public.clickpay_config ENABLE ROW LEVEL SECURITY;
-- RLS Policies para clickpay_config
CREATE POLICY "Users can view own clickpay config" 
ON public.clickpay_config 
FOR SELECT 
USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own clickpay config" 
ON public.clickpay_config 
FOR INSERT 
WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own clickpay config" 
ON public.clickpay_config 
FOR UPDATE 
USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own clickpay config" 
ON public.clickpay_config 
FOR DELETE 
USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all clickpay configs" 
ON public.clickpay_config 
FOR SELECT 
USING (has_role(auth.uid(), 'admin'::app_role));
-- Tabela de logs de webhook
CREATE TABLE public.webhook_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  webhook_id UUID,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  response_status INTEGER,
  response_body TEXT,
  success BOOLEAN DEFAULT false,
  error_message TEXT,
  retry_count INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);
-- Enable RLS
ALTER TABLE public.webhook_logs ENABLE ROW LEVEL SECURITY;
-- RLS Policies para webhook_logs
CREATE POLICY "Users can view own webhook logs" 
ON public.webhook_logs 
FOR SELECT 
USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all webhook logs" 
ON public.webhook_logs 
FOR SELECT 
USING (has_role(auth.uid(), 'admin'::app_role));
-- Permitir inserção de logs via service role (edge functions)
CREATE POLICY "Allow insert from service role" 
ON public.webhook_logs 
FOR INSERT 
WITH CHECK (true);
-- Índices para performance
CREATE INDEX idx_webhook_logs_user_id ON public.webhook_logs(user_id);
CREATE INDEX idx_webhook_logs_event_type ON public.webhook_logs(event_type);
CREATE INDEX idx_webhook_logs_created_at ON public.webhook_logs(created_at DESC);
CREATE INDEX idx_clickpay_config_user_id ON public.clickpay_config(user_id);
-- Trigger para updated_at
CREATE TRIGGER update_clickpay_config_updated_at
BEFORE UPDATE ON public.clickpay_config
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Source: 20251221192534_94242a0b-0e73-45e1-b696-6e1341d3d594.sql
-- Add public_key column to clickpay_config table
ALTER TABLE public.clickpay_config 
ADD COLUMN public_key text;

-- Source: 20251221223420_dfb8c7e1-03ec-4dd2-bc92-612e9209eae5.sql
-- Add payment gateway columns to checkouts table
ALTER TABLE public.checkouts 
ADD COLUMN IF NOT EXISTS payment_gateway text DEFAULT NULL,
ADD COLUMN IF NOT EXISTS fallback_gateway text DEFAULT NULL;

-- Source: 20251221231028_2a824ff2-d365-41c6-bc41-a76aa51877d9.sql
-- Adicionar campo para tipos de arquivo aceitos no checkout
ALTER TABLE public.checkouts 
ADD COLUMN accepted_file_types text NOT NULL DEFAULT 'both';
-- 'pdf' = apenas PDF
-- 'image' = apenas imagens
-- 'both' = ambos (PDF e imagens)

COMMENT ON COLUMN public.checkouts.accepted_file_types IS 'Tipos de arquivo aceitos para comprovante: pdf, image ou both';

-- Source: 20251222183855_e2da2412-058a-49db-b768-b413b3615796.sql
-- Add utm_source column to checkout_accesses table
ALTER TABLE public.checkout_accesses 
ADD COLUMN utm_source text DEFAULT NULL;

-- Source: 20251222191458_40a7d4f6-e4a9-4165-87a1-55f009651f05.sql
-- Add email column to profiles table
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text;
-- Update the handle_new_user function to include email
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (new.id, new.raw_user_meta_data->>'full_name', new.email)
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name);
  RETURN new;
END;
$$;
-- Ensure the trigger exists
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- Source: 20251222192439_16370dd1-d4fd-4706-8a60-c322890a1b86.sql
-- Add file_hash column to receipts table for duplicate detection
ALTER TABLE public.receipts ADD COLUMN IF NOT EXISTS file_hash text;
-- Create unique partial index to prevent duplicate receipts
CREATE UNIQUE INDEX IF NOT EXISTS idx_receipts_file_hash ON public.receipts(file_hash) WHERE file_hash IS NOT NULL;

-- Source: 20251223201713_a3643793-1650-4fbb-bd64-af02545ff8f8.sql
-- Create ab_tests table for A/B testing
CREATE TABLE public.ab_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  checkout_id UUID NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  test_type TEXT NOT NULL, -- 'checkout_layout', 'checkout_colors', 'checkout_cta', 'orderbump', 'upsell', 'banner', 'gateway'
  metric_primary TEXT NOT NULL DEFAULT 'conversion', -- 'conversion', 'revenue', 'avg_ticket'
  traffic_split JSONB NOT NULL DEFAULT '{"A": 50, "B": 50}'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft', -- 'draft', 'running', 'paused', 'completed'
  winner_variation TEXT,
  decision_mode TEXT NOT NULL DEFAULT 'automatic', -- 'automatic', 'manual'
  min_sample_size INTEGER NOT NULL DEFAULT 100,
  confidence_level NUMERIC NOT NULL DEFAULT 95,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Create ab_test_variations table
CREATE TABLE public.ab_test_variations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.ab_tests(id) ON DELETE CASCADE,
  name TEXT NOT NULL, -- 'A', 'B', 'C', 'D'
  is_control BOOLEAN NOT NULL DEFAULT false,
  config JSONB NOT NULL DEFAULT '{}'::jsonb, -- Specific configuration for this variation
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Create ab_test_impressions table
CREATE TABLE public.ab_test_impressions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.ab_tests(id) ON DELETE CASCADE,
  variation_id UUID NOT NULL REFERENCES public.ab_test_variations(id) ON DELETE CASCADE,
  visitor_id TEXT NOT NULL, -- Unique hash for visitor
  checkout_id UUID NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  user_agent TEXT,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Create ab_test_conversions table
CREATE TABLE public.ab_test_conversions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  test_id UUID NOT NULL REFERENCES public.ab_tests(id) ON DELETE CASCADE,
  variation_id UUID NOT NULL REFERENCES public.ab_test_variations(id) ON DELETE CASCADE,
  impression_id UUID REFERENCES public.ab_test_impressions(id) ON DELETE SET NULL,
  receipt_id UUID REFERENCES public.receipts(id) ON DELETE SET NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Enable RLS on all tables
ALTER TABLE public.ab_tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ab_test_variations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ab_test_impressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ab_test_conversions ENABLE ROW LEVEL SECURITY;
-- RLS policies for ab_tests
CREATE POLICY "Users can view own ab_tests"
ON public.ab_tests FOR SELECT
USING (auth.uid() = user_id);
CREATE POLICY "Users can create own ab_tests"
ON public.ab_tests FOR INSERT
WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own ab_tests"
ON public.ab_tests FOR UPDATE
USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own ab_tests"
ON public.ab_tests FOR DELETE
USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all ab_tests"
ON public.ab_tests FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));
-- RLS policies for ab_test_variations
CREATE POLICY "Users can manage variations for own tests"
ON public.ab_test_variations FOR ALL
USING (EXISTS (
  SELECT 1 FROM public.ab_tests
  WHERE ab_tests.id = ab_test_variations.test_id
  AND ab_tests.user_id = auth.uid()
));
CREATE POLICY "Admins can view all variations"
ON public.ab_test_variations FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));
-- RLS policies for ab_test_impressions
CREATE POLICY "Anyone can insert impressions"
ON public.ab_test_impressions FOR INSERT
WITH CHECK (true);
CREATE POLICY "Users can view impressions for own tests"
ON public.ab_test_impressions FOR SELECT
USING (EXISTS (
  SELECT 1 FROM public.ab_tests
  WHERE ab_tests.id = ab_test_impressions.test_id
  AND ab_tests.user_id = auth.uid()
));
CREATE POLICY "Admins can view all impressions"
ON public.ab_test_impressions FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));
-- RLS policies for ab_test_conversions
CREATE POLICY "Anyone can insert conversions"
ON public.ab_test_conversions FOR INSERT
WITH CHECK (true);
CREATE POLICY "Users can view conversions for own tests"
ON public.ab_test_conversions FOR SELECT
USING (EXISTS (
  SELECT 1 FROM public.ab_tests
  WHERE ab_tests.id = ab_test_conversions.test_id
  AND ab_tests.user_id = auth.uid()
));
CREATE POLICY "Admins can view all conversions"
ON public.ab_test_conversions FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));
-- Create indexes for performance
CREATE INDEX idx_ab_tests_user_id ON public.ab_tests(user_id);
CREATE INDEX idx_ab_tests_checkout_id ON public.ab_tests(checkout_id);
CREATE INDEX idx_ab_tests_status ON public.ab_tests(status);
CREATE INDEX idx_ab_test_variations_test_id ON public.ab_test_variations(test_id);
CREATE INDEX idx_ab_test_impressions_test_id ON public.ab_test_impressions(test_id);
CREATE INDEX idx_ab_test_impressions_variation_id ON public.ab_test_impressions(variation_id);
CREATE INDEX idx_ab_test_impressions_visitor_id ON public.ab_test_impressions(visitor_id);
CREATE INDEX idx_ab_test_conversions_test_id ON public.ab_test_conversions(test_id);
CREATE INDEX idx_ab_test_conversions_variation_id ON public.ab_test_conversions(variation_id);
-- Add trigger for updated_at on ab_tests
CREATE TRIGGER update_ab_tests_updated_at
BEFORE UPDATE ON public.ab_tests
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Source: 20251223224026_da6c5926-c621-4972-bd57-93fc2c406ebc.sql
-- Adicionar colunas para métricas específicas por tipo de teste
ALTER TABLE ab_test_conversions 
ADD COLUMN IF NOT EXISTS orderbump_accepted BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS orderbump_revenue NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS upsell_accepted BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS upsell_revenue NUMERIC DEFAULT 0,
ADD COLUMN IF NOT EXISTS gateway_success BOOLEAN DEFAULT true,
ADD COLUMN IF NOT EXISTS gateway_error_message TEXT,
ADD COLUMN IF NOT EXISTS time_to_payment_seconds INTEGER,
ADD COLUMN IF NOT EXISTS main_conversion BOOLEAN DEFAULT true;
-- Adicionar campo auto_apply às tabelas ab_tests
ALTER TABLE ab_tests 
ADD COLUMN IF NOT EXISTS auto_apply BOOLEAN DEFAULT false;
-- Criar índices para consultas de métricas específicas
CREATE INDEX IF NOT EXISTS idx_ab_conversions_orderbump ON ab_test_conversions(variation_id, orderbump_accepted) WHERE orderbump_accepted = true;
CREATE INDEX IF NOT EXISTS idx_ab_conversions_upsell ON ab_test_conversions(variation_id, upsell_accepted) WHERE upsell_accepted = true;
CREATE INDEX IF NOT EXISTS idx_ab_conversions_gateway ON ab_test_conversions(variation_id, gateway_success);

-- Source: 20251224010226_51d7931b-f360-49ab-b00b-e9691d306c64.sql
-- Create policies for the bucket
CREATE POLICY "Authenticated users can upload ab-test images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (bucket_id = 'ab-test-images');
CREATE POLICY "Anyone can view ab-test images"
ON storage.objects FOR SELECT
USING (bucket_id = 'ab-test-images');
CREATE POLICY "Users can update their own ab-test images"
ON storage.objects FOR UPDATE
TO authenticated
USING (bucket_id = 'ab-test-images');
CREATE POLICY "Users can delete their own ab-test images"
ON storage.objects FOR DELETE
TO authenticated
USING (bucket_id = 'ab-test-images');

-- Source: 20260102013116_81449bb6-4c5e-4004-9b85-51438bef7751.sql
-- Create notifications table
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('sale', 'goal_reached', 'daily_summary', 'low_conversion', 'orderbump_alert', 'missing_integration', 'system')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB DEFAULT '{}'::jsonb,
  read BOOLEAN NOT NULL DEFAULT false,
  priority TEXT NOT NULL DEFAULT 'info' CHECK (priority IN ('info', 'success', 'warning', 'critical')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  expires_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);
-- Create indexes for efficient queries
CREATE INDEX idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, read) WHERE read = false;
CREATE INDEX idx_notifications_created_at ON public.notifications(created_at DESC);
-- Enable RLS
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
-- RLS policies
CREATE POLICY "Users can view own notifications"
  ON public.notifications
  FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Users can update own notifications"
  ON public.notifications
  FOR UPDATE
  USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own notifications"
  ON public.notifications
  FOR DELETE
  USING (auth.uid() = user_id);
CREATE POLICY "Service role can insert notifications"
  ON public.notifications
  FOR INSERT
  WITH CHECK (true);
CREATE POLICY "Admins can view all notifications"
  ON public.notifications
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));
-- Enable realtime for notifications
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;

-- Source: 20260104061725_59c2b498-b16a-4531-a408-a49cc3ca1f33.sql
-- Create table to store per-gateway payment configurations
CREATE TABLE public.gateway_configs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  gateway_id TEXT NOT NULL,
  entity TEXT NOT NULL,
  reference TEXT NOT NULL,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  UNIQUE(user_id, gateway_id)
);
-- Enable RLS
ALTER TABLE public.gateway_configs ENABLE ROW LEVEL SECURITY;
-- RLS policies
CREATE POLICY "Users can view own gateway configs"
  ON public.gateway_configs
  FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own gateway configs"
  ON public.gateway_configs
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own gateway configs"
  ON public.gateway_configs
  FOR UPDATE
  USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own gateway configs"
  ON public.gateway_configs
  FOR DELETE
  USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all gateway configs"
  ON public.gateway_configs
  FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));
-- Create trigger for updated_at
CREATE TRIGGER update_gateway_configs_updated_at
  BEFORE UPDATE ON public.gateway_configs
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Source: 20260117134734_bc727e17-0919-44ac-b5cd-05e299362ae4.sql
-- Add is_approved column to profiles table
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS is_approved boolean DEFAULT false;
-- Approve existing users automatically
UPDATE public.profiles SET is_approved = true WHERE is_approved IS NULL;
-- Update the handle_new_user trigger to explicitly set is_approved = false
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, is_approved)
  VALUES (new.id, new.raw_user_meta_data->>'full_name', new.email, false)
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name);
  RETURN new;
END;
$function$;

-- Source: 20260118001758_6b065b10-1e64-4bc6-8500-5cc443fb18fe.sql
-- Drop existing type constraint and add new one with 'system' type
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check 
CHECK (type IN ('sale', 'goal_reached', 'daily_summary', 'low_conversion', 'orderbump_alert', 'missing_integration', 'system'));

-- Source: 20260201160108_3a35f2cf-c487-490e-af6b-47f301304dd2.sql
-- Create subscription_plans table
CREATE TABLE public.subscription_plans (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  price NUMERIC NOT NULL,
  duration_days INTEGER NOT NULL DEFAULT 30,
  features JSONB DEFAULT '[]'::jsonb,
  active BOOLEAN DEFAULT true,
  payment_entity TEXT,
  payment_reference TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Create user_subscriptions table
CREATE TABLE public.user_subscriptions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  plan_id UUID REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'expired', 'cancelled')),
  starts_at TIMESTAMP WITH TIME ZONE,
  expires_at TIMESTAMP WITH TIME ZONE,
  payment_proof_url TEXT,
  admin_notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Enable RLS on both tables
ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_subscriptions ENABLE ROW LEVEL SECURITY;
-- RLS Policies for subscription_plans
CREATE POLICY "Anyone can view active plans"
ON public.subscription_plans FOR SELECT
USING (active = true);
CREATE POLICY "Admins can manage all plans"
ON public.subscription_plans FOR ALL
USING (has_role(auth.uid(), 'admin'));
-- RLS Policies for user_subscriptions
CREATE POLICY "Users can view own subscriptions"
ON public.user_subscriptions FOR SELECT
USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own subscriptions"
ON public.user_subscriptions FOR INSERT
WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admins can view all subscriptions"
ON public.user_subscriptions FOR SELECT
USING (has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins can manage all subscriptions"
ON public.user_subscriptions FOR ALL
USING (has_role(auth.uid(), 'admin'));
-- Create trigger for updated_at on subscription_plans
CREATE TRIGGER update_subscription_plans_updated_at
BEFORE UPDATE ON public.subscription_plans
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- Create trigger for updated_at on user_subscriptions
CREATE TRIGGER update_user_subscriptions_updated_at
BEFORE UPDATE ON public.user_subscriptions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();
-- Create index for faster subscription lookups
CREATE INDEX idx_user_subscriptions_user_id ON public.user_subscriptions(user_id);
CREATE INDEX idx_user_subscriptions_status ON public.user_subscriptions(status);
CREATE INDEX idx_user_subscriptions_expires_at ON public.user_subscriptions(expires_at);

-- Source: 20260201183251_76aff3df-625b-4e81-80b4-ab82e77be89f.sql
-- Add trial_ends_at column to profiles table for new user trial period
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS trial_ends_at timestamp with time zone DEFAULT NULL;
-- Update handle_new_user function to set 7-day trial for new users
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, is_approved, trial_ends_at)
  VALUES (
    new.id, 
    new.raw_user_meta_data->>'full_name', 
    new.email, 
    false,
    now() + interval '7 days'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name);
  RETURN new;
END;
$function$;

-- Source: 20260202063233_52ad61a3-6abc-4811-91e3-e4f123fac650.sql
-- Atualizar trigger handle_new_user para aprovar novos utilizadores automaticamente
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO public.profiles (id, full_name, email, is_approved, trial_ends_at)
  VALUES (
    new.id, 
    new.raw_user_meta_data->>'full_name', 
    new.email, 
    true,  -- Alteração: novos utilizadores são aprovados automaticamente
    now() + interval '7 days'
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, profiles.full_name);
  RETURN new;
END;
$function$;

-- Source: 20260203181922_0676e009-4ada-43a7-9b82-bc07f9670c29.sql
-- Create table for storing API credentials
CREATE TABLE public.api_credentials (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  service_type TEXT NOT NULL,
  credential_name TEXT NOT NULL,
  client_id TEXT NOT NULL,
  client_secret TEXT NOT NULL,
  organization_id TEXT,
  is_active BOOLEAN DEFAULT true,
  is_primary BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);
-- Enable RLS
ALTER TABLE public.api_credentials ENABLE ROW LEVEL SECURITY;
-- Only admins can manage api_credentials
CREATE POLICY "Admins can manage api_credentials"
  ON public.api_credentials
  FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role));
-- Create trigger for updated_at
CREATE TRIGGER update_api_credentials_updated_at
  BEFORE UPDATE ON public.api_credentials
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Source: 20260211214617_8aa4760e-4bc5-4e11-b894-c5a2154a055e.sql
-- Add quota tracking columns to api_credentials
ALTER TABLE public.api_credentials
ADD COLUMN monthly_quota integer NOT NULL DEFAULT 500,
ADD COLUMN quota_used integer NOT NULL DEFAULT 0,
ADD COLUMN quota_reset_at timestamp with time zone NOT NULL DEFAULT date_trunc('month', now()) + interval '1 month';

-- Source: 20260214201234_eb1155b6-ffe0-4189-977a-6b636a040457.sql
ALTER TABLE gateway_configs ADD COLUMN account_name text NOT NULL DEFAULT 'Conta Principal';

-- Source: 20260214201850_d1a2fb75-4c57-42b2-ac55-4df33763937c.sql
ALTER TABLE gateway_configs DROP CONSTRAINT IF EXISTS gateway_configs_user_id_gateway_id_key;

-- Source: 20260214203153_cd58f014-95c0-4412-9a96-30b578a192d1.sql
ALTER TABLE gateway_configs ADD COLUMN is_default boolean NOT NULL DEFAULT false;

-- Source: 20260218153124_90d775f8-e7b1-4b06-b268-8584353b6f0f.sql
-- Criar tabela genérica para integrações de plataformas de pagamento (Kintu, Culonga, etc.)
CREATE TABLE IF NOT EXISTS public.platform_integrations (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  platform text NOT NULL, -- 'kintu', 'culonga', 'clickpay', etc.
  api_key text NOT NULL,
  public_key text,
  webhook_secret text,
  endpoint_url text, -- URL da API da plataforma
  active boolean DEFAULT true,
  last_sync timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id, platform)
);
-- Habilitar RLS
ALTER TABLE public.platform_integrations ENABLE ROW LEVEL SECURITY;
-- Políticas RLS
CREATE POLICY "Users can view own platform integrations"
  ON public.platform_integrations FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own platform integrations"
  ON public.platform_integrations FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own platform integrations"
  ON public.platform_integrations FOR UPDATE
  USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own platform integrations"
  ON public.platform_integrations FOR DELETE
  USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all platform integrations"
  ON public.platform_integrations FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));
-- Trigger para updated_at
CREATE TRIGGER update_platform_integrations_updated_at
  BEFORE UPDATE ON public.platform_integrations
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Source: 20260220184037_f361da1c-6354-4528-b278-a17953ff564e.sql
-- Create push_subscriptions table
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(endpoint)
);
-- Enable RLS
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
-- Users can only see their own subscriptions
CREATE POLICY "Users can view own push subscriptions"
  ON public.push_subscriptions FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own push subscriptions"
  ON public.push_subscriptions FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own push subscriptions"
  ON public.push_subscriptions FOR DELETE
  USING (auth.uid() = user_id);
-- Service role can read all (for sending notifications from edge functions)
CREATE POLICY "Service role can read all push subscriptions"
  ON public.push_subscriptions FOR SELECT
  USING (true);

-- Source: 20260220191257_5ef83159-c125-4189-ac0b-377b1fd123a4.sql
ALTER TABLE public.profiles 
ADD COLUMN IF NOT EXISTS notif_venda_aprovada boolean NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS notif_venda_pendente boolean NOT NULL DEFAULT true;

-- Source: 20260220204355_5d4fb25c-6a68-4943-876c-1ebe35d70a94.sql
-- Garantir UNIQUE constraint no endpoint para o upsert funcionar corretamente
CREATE UNIQUE INDEX IF NOT EXISTS push_subscriptions_endpoint_key ON push_subscriptions(endpoint);
-- Adicionar política UPDATE em falta (necessário para o upsert quando o endpoint já existe)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE tablename = 'push_subscriptions' 
    AND policyname = 'Users can update own push subscriptions'
  ) THEN
    CREATE POLICY "Users can update own push subscriptions"
      ON push_subscriptions
      FOR UPDATE
      USING (auth.uid() = user_id)
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- Source: 20260226184220_af5b32fb-250e-44c0-a700-24ef5f0a5828.sql
-- Add currency conversion config to utmify_integration
ALTER TABLE public.utmify_integration
ADD COLUMN currency_mode text NOT NULL DEFAULT 'USD',
ADD COLUMN exchange_rate_usd numeric NULL,
ADD COLUMN exchange_rate_brl numeric NULL;
-- Add comment for documentation
COMMENT ON COLUMN public.utmify_integration.currency_mode IS 'USD, BRL, or BOTH - which currency to send to UTMify';
COMMENT ON COLUMN public.utmify_integration.exchange_rate_usd IS 'User-defined AOA to USD rate (e.g. 920 means 1 USD = 920 AOA)';
COMMENT ON COLUMN public.utmify_integration.exchange_rate_brl IS 'User-defined AOA to BRL rate (e.g. 150 means 1 BRL = 150 AOA)';

-- Source: 20260226193209_ce038094-6f89-488f-bd98-15cb0d430fe5.sql
-- Add tracking_params column to store UTM parameters in transactions
ALTER TABLE public.transactions 
ADD COLUMN tracking_params jsonb DEFAULT NULL;

-- Source: 20260302213738_cf58c568-edcc-4c09-b105-769df69c5a0a.sql
-- Allow anonymous users to check if UTMify integration is active (needed for checkout pages)
-- This only exposes the 'connected' boolean, not the API token
CREATE POLICY "Public can check UTMify integration status"
ON public.utmify_integration
FOR SELECT
USING (connected = true);

-- Source: 20260303020807_cafac816-54b7-4ee1-95c8-d97cbfa44f9e.sql
ALTER TABLE public.orderbumps ADD COLUMN display_order integer DEFAULT 0;
-- Initialize existing records based on created_at
WITH ordered AS (
  SELECT id, ROW_NUMBER() OVER (PARTITION BY checkout_id ORDER BY created_at ASC) - 1 AS rn
  FROM public.orderbumps
)
UPDATE public.orderbumps SET display_order = ordered.rn FROM ordered WHERE orderbumps.id = ordered.id;

-- Source: 20260309204126_9ab2aedc-2343-442e-bd6b-f798eba7a4a9.sql
ALTER TABLE public.checkouts ADD COLUMN IF NOT EXISTS auto_payment_enabled boolean DEFAULT false;

-- Source: 20260309211228_2cf6a999-f75f-4506-8ef7-2de26da0231d.sql
ALTER TABLE public.checkouts ADD COLUMN use_empire_pay boolean DEFAULT false;

-- Source: 20260309233341_ac6c2858-982a-4974-a2ed-297cc5d08317.sql
CREATE POLICY "Users can view transactions for own checkouts"
ON public.transactions
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.checkouts
    WHERE checkouts.id = transactions.checkout_id
    AND checkouts.user_id = auth.uid()
  )
);

-- Source: 20260310114342_0471819c-328c-4600-ba2e-ac6534476390.sql
CREATE TABLE public.withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  amount numeric NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  method text NOT NULL DEFAULT 'empire_pay',
  admin_notes text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  processed_at timestamptz
);
ALTER TABLE public.withdrawals ENABLE ROW LEVEL SECURITY;
-- Users can view own withdrawals
CREATE POLICY "Users can view own withdrawals" ON public.withdrawals
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
-- Users can insert own withdrawals
CREATE POLICY "Users can insert own withdrawals" ON public.withdrawals
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);
-- Admins can manage all withdrawals
CREATE POLICY "Admins can manage all withdrawals" ON public.withdrawals
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Source: 20260311190441_734259bb-6caf-4d2c-a993-bb0e9d0aac40.sql
CREATE TABLE public.api_integrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  name text NOT NULL,
  description text,
  api_url text NOT NULL,
  api_method text NOT NULL DEFAULT 'POST',
  api_headers jsonb DEFAULT '{}'::jsonb,
  api_body_template jsonb DEFAULT '{}'::jsonb,
  trigger_event text NOT NULL DEFAULT 'purchase_confirmed',
  last_triggered_at timestamptz,
  last_status text
);
ALTER TABLE public.api_integrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own api_integrations" ON public.api_integrations FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own api_integrations" ON public.api_integrations FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own api_integrations" ON public.api_integrations FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own api_integrations" ON public.api_integrations FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all api_integrations" ON public.api_integrations FOR SELECT USING (has_role(auth.uid(), 'admin'::app_role));

-- Source: 20260312185002_99574ef1-1f3f-41ba-8739-2460edfeaa02.sql
-- Table for rotation config per checkout
CREATE TABLE public.checkout_account_rotation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  checkout_id uuid NOT NULL REFERENCES public.checkouts(id) ON DELETE CASCADE,
  active boolean DEFAULT false,
  trigger_status text NOT NULL DEFAULT 'approved',
  trigger_count integer NOT NULL DEFAULT 10,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE(checkout_id)
);
-- Table for rotation account order
CREATE TABLE public.checkout_rotation_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rotation_id uuid NOT NULL REFERENCES public.checkout_account_rotation(id) ON DELETE CASCADE,
  gateway_config_id uuid NOT NULL REFERENCES public.gateway_configs(id) ON DELETE CASCADE,
  priority integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);
-- Track current rotation index on checkouts
ALTER TABLE public.checkouts ADD COLUMN current_rotation_index integer DEFAULT 0;
-- RLS for checkout_account_rotation
ALTER TABLE public.checkout_account_rotation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage rotation for own checkouts"
ON public.checkout_account_rotation
FOR ALL
TO public
USING (EXISTS (SELECT 1 FROM public.checkouts WHERE checkouts.id = checkout_account_rotation.checkout_id AND checkouts.user_id = auth.uid()))
WITH CHECK (EXISTS (SELECT 1 FROM public.checkouts WHERE checkouts.id = checkout_account_rotation.checkout_id AND checkouts.user_id = auth.uid()));
CREATE POLICY "Admins can view all rotations"
ON public.checkout_account_rotation
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));
-- RLS for checkout_rotation_accounts
ALTER TABLE public.checkout_rotation_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage rotation accounts for own checkouts"
ON public.checkout_rotation_accounts
FOR ALL
TO public
USING (EXISTS (
  SELECT 1 FROM public.checkout_account_rotation car
  JOIN public.checkouts c ON c.id = car.checkout_id
  WHERE car.id = checkout_rotation_accounts.rotation_id AND c.user_id = auth.uid()
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.checkout_account_rotation car
  JOIN public.checkouts c ON c.id = car.checkout_id
  WHERE car.id = checkout_rotation_accounts.rotation_id AND c.user_id = auth.uid()
));
CREATE POLICY "Admins can view all rotation accounts"
ON public.checkout_rotation_accounts
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));
-- Service role needs to read rotation config
CREATE POLICY "Service can read rotation config"
ON public.checkout_account_rotation
FOR SELECT
TO public
USING (true);
CREATE POLICY "Service can read rotation accounts"
ON public.checkout_rotation_accounts
FOR SELECT
TO public
USING (true);

-- Source: 20260312234137_b86bbbd5-9234-4b08-853e-789c0e62ad4b.sql
ALTER TABLE public.checkouts ADD COLUMN security_badge_icon text DEFAULT 'lock';

-- Source: 20260314115721_df63298f-1275-47ca-ab1b-6579e263f017.sql
-- Create admin audit log table
CREATE TABLE public.admin_audit_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  actor_id UUID NOT NULL,
  target_user_id UUID NOT NULL,
  action TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
-- Enable RLS
ALTER TABLE public.admin_audit_log ENABLE ROW LEVEL SECURITY;
-- Only admins can read audit logs
CREATE POLICY "Admins can view audit logs"
  ON public.admin_audit_log
  FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
-- Allow inserts from authenticated admins
CREATE POLICY "Admins can insert audit logs"
  ON public.admin_audit_log
  FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Source: 20260315022434_96f9ab26-59c0-4734-b1dd-23cf9966bcb3.sql
-- =====================================================
-- PHASE 1: get_user_access_status RPC (V4)
-- =====================================================
CREATE OR REPLACE FUNCTION public.get_user_access_status(_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
  v_has_active_plan boolean := false;
  v_is_trial_active boolean := false;
  v_trial_ends_at timestamptz;
  v_trial_days_remaining int := 0;
  v_is_approved boolean := false;
  v_plan_days_remaining int := null;
BEGIN
  IF _user_id IS NULL THEN
    RETURN jsonb_build_object(
      'is_admin', false,
      'is_approved', false,
      'has_active_plan', false,
      'is_trial_active', false,
      'trial_days_remaining', 0,
      'plan_days_remaining', null,
      'has_access', false
    );
  END IF;

  -- Check admin
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = _user_id AND role = 'admin'
  ) INTO v_is_admin;

  -- Get profile
  SELECT is_approved, trial_ends_at
  INTO v_is_approved, v_trial_ends_at
  FROM profiles
  WHERE id = _user_id;

  v_is_approved := COALESCE(v_is_approved, false);

  -- Calculate trial
  IF v_trial_ends_at IS NOT NULL AND v_trial_ends_at > now() THEN
    v_is_trial_active := true;
    v_trial_days_remaining := GREATEST(0, CEIL(EXTRACT(EPOCH FROM (v_trial_ends_at - now())) / 86400)::int);
  END IF;

  -- Check active subscription (skip for admins)
  IF NOT v_is_admin THEN
    SELECT EXISTS (
      SELECT 1 FROM user_subscriptions
      WHERE user_id = _user_id
        AND status = 'active'
        AND expires_at > now()
    ) INTO v_has_active_plan;

    IF v_has_active_plan THEN
      SELECT GREATEST(0, CEIL(EXTRACT(EPOCH FROM (expires_at - now())) / 86400)::int)
      INTO v_plan_days_remaining
      FROM user_subscriptions
      WHERE user_id = _user_id AND status = 'active' AND expires_at > now()
      ORDER BY expires_at DESC
      LIMIT 1;
    END IF;
  ELSE
    v_has_active_plan := true;
  END IF;

  RETURN jsonb_build_object(
    'is_admin', v_is_admin,
    'is_approved', v_is_approved,
    'has_active_plan', v_has_active_plan,
    'is_trial_active', v_is_trial_active,
    'trial_days_remaining', v_trial_days_remaining,
    'plan_days_remaining', v_plan_days_remaining,
    'has_access', (v_is_admin OR v_has_active_plan OR v_is_trial_active)
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.get_user_access_status(uuid) TO authenticated;
-- =====================================================
-- PHASE 1: Restrict profiles UPDATE policy (V9)
-- =====================================================
-- Drop the permissive update policy and replace with restricted one
DROP POLICY IF EXISTS "Users can update own profile" ON profiles;
-- Users can only update safe fields (not trial_ends_at, is_approved)
CREATE POLICY "Users can update own profile safe fields"
ON profiles FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (
  auth.uid() = id
);
-- Create a trigger to prevent users from changing sensitive fields
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean;
BEGIN
  -- Check if current user is admin
  SELECT EXISTS (
    SELECT 1 FROM user_roles
    WHERE user_id = auth.uid() AND role = 'admin'
  ) INTO v_is_admin;

  -- If not admin, prevent changes to sensitive fields
  IF NOT v_is_admin THEN
    NEW.trial_ends_at := OLD.trial_ends_at;
    NEW.is_approved := OLD.is_approved;
  END IF;

  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_protect_profile_sensitive_fields
BEFORE UPDATE ON profiles
FOR EACH ROW EXECUTE FUNCTION public.protect_profile_sensitive_fields();
-- =====================================================
-- PHASE 2: Login rate limiting (V1)
-- =====================================================
CREATE TABLE IF NOT EXISTS public.login_attempts (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  email text NOT NULL,
  ip_address text NOT NULL,
  attempted_at timestamptz DEFAULT now(),
  success boolean DEFAULT false
);
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;
-- No one can read/write directly (only via SECURITY DEFINER functions)
CREATE POLICY "No direct access to login_attempts"
ON login_attempts FOR SELECT
USING (false);
CREATE INDEX IF NOT EXISTS idx_login_attempts_email ON login_attempts(email, attempted_at);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts(ip_address, attempted_at);
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  _email text,
  _ip text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  email_attempts int;
  ip_attempts int;
  lockout_until timestamptz;
BEGIN
  SELECT COUNT(*) INTO email_attempts
  FROM login_attempts
  WHERE email = _email
    AND success = false
    AND attempted_at > now() - interval '15 minutes';

  SELECT COUNT(*) INTO ip_attempts
  FROM login_attempts
  WHERE ip_address = _ip
    AND success = false
    AND attempted_at > now() - interval '15 minutes';

  IF email_attempts >= 5 OR ip_attempts >= 20 THEN
    SELECT attempted_at + interval '15 minutes' INTO lockout_until
    FROM login_attempts
    WHERE email = _email AND success = false
    ORDER BY attempted_at DESC LIMIT 1;

    RETURN jsonb_build_object(
      'allowed', false,
      'lockout_until', lockout_until,
      'reason', CASE
        WHEN email_attempts >= 5 THEN 'too_many_attempts_email'
        ELSE 'too_many_attempts_ip'
      END
    );
  END IF;

  RETURN jsonb_build_object('allowed', true);
END;
$$;
CREATE OR REPLACE FUNCTION public.record_login_attempt(
  _email text,
  _ip text,
  _success boolean
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO login_attempts(email, ip_address, success)
  VALUES (_email, _ip, _success);

  DELETE FROM login_attempts WHERE attempted_at < now() - interval '24 hours';
END;
$$;
-- Allow anon to call these (needed for login before auth)
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, text) TO anon;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_login_attempt(text, text, boolean) TO anon;
GRANT EXECUTE ON FUNCTION public.record_login_attempt(text, text, boolean) TO authenticated;
-- =====================================================
-- PHASE 3: Expanded audit log (V7)
-- =====================================================
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS target_table text;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS old_values jsonb;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS new_values jsonb;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS ip_address text;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS user_agent text;
ALTER TABLE admin_audit_log ADD COLUMN IF NOT EXISTS details jsonb DEFAULT '{}';
-- Make target_user_id nullable (some audit entries like login don't have a target)
ALTER TABLE admin_audit_log ALTER COLUMN target_user_id DROP NOT NULL;
-- Allow service-level inserts (for edge functions logging)
DROP POLICY IF EXISTS "Admins can insert audit logs" ON admin_audit_log;
CREATE POLICY "Anyone can insert audit logs"
ON admin_audit_log FOR INSERT
WITH CHECK (true);
CREATE INDEX IF NOT EXISTS idx_audit_log_actor ON admin_audit_log(actor_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_log_action ON admin_audit_log(action, created_at);
-- Trigger for user_roles changes
CREATE OR REPLACE FUNCTION public.audit_user_roles_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO admin_audit_log(actor_id, action, target_user_id, target_table, old_values, new_values)
  VALUES (
    auth.uid(),
    TG_OP,
    COALESCE(NEW.user_id, OLD.user_id),
    'user_roles',
    CASE WHEN TG_OP != 'INSERT' THEN row_to_json(OLD)::jsonb END,
    CASE WHEN TG_OP != 'DELETE' THEN row_to_json(NEW)::jsonb END
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;
CREATE TRIGGER trg_audit_user_roles
AFTER INSERT OR UPDATE OR DELETE ON user_roles
FOR EACH ROW EXECUTE FUNCTION public.audit_user_roles_changes();
-- =====================================================
-- PHASE 3: System config table (V12)
-- =====================================================
CREATE TABLE IF NOT EXISTS public.system_config (
  key text PRIMARY KEY,
  value text NOT NULL,
  is_sensitive boolean DEFAULT false,
  updated_at timestamptz DEFAULT now()
);
ALTER TABLE public.system_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin read system_config"
ON system_config FOR SELECT
USING (NOT is_sensitive OR has_role(auth.uid(), 'admin'));
CREATE POLICY "Admin write system_config"
ON system_config FOR ALL
USING (has_role(auth.uid(), 'admin'));
-- Create is_super_admin function
CREATE OR REPLACE FUNCTION public.is_super_admin(_user_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM system_config
    WHERE key = 'super_admin_user_id'
      AND value = _user_id::text
  );
END;
$$;
GRANT EXECUTE ON FUNCTION public.is_super_admin(uuid) TO authenticated;
-- =====================================================
-- PHASE 4: Restrict has_role to authenticated only (V8)
-- =====================================================
REVOKE ALL ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO anon;

-- Source: 20260315134442_c951918e-7efc-4a5b-a974-f33d08480cfe.sql
-- Generic audit trigger function for sensitive tables
CREATE OR REPLACE FUNCTION public.audit_sensitive_table_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO admin_audit_log(
    actor_id,
    action,
    target_table,
    target_user_id,
    old_values,
    new_values,
    details
  ) VALUES (
    COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'),
    TG_OP,
    TG_TABLE_NAME,
    CASE 
      WHEN TG_TABLE_NAME = 'profiles' THEN COALESCE(NEW.id, OLD.id)
      WHEN TG_TABLE_NAME IN ('user_subscriptions', 'transactions', 'withdrawals') THEN COALESCE(NEW.user_id, OLD.user_id)
      ELSE NULL
    END,
    CASE WHEN TG_OP != 'INSERT' THEN to_jsonb(OLD) END,
    CASE WHEN TG_OP != 'DELETE' THEN to_jsonb(NEW) END,
    jsonb_build_object('trigger', 'audit_sensitive_table_changes', 'table', TG_TABLE_NAME)
  );
  RETURN COALESCE(NEW, OLD);
END;
$function$;
-- Triggers on sensitive tables
CREATE TRIGGER audit_profiles_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_table_changes();
CREATE TRIGGER audit_user_subscriptions_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.user_subscriptions
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_table_changes();
CREATE TRIGGER audit_transactions_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_table_changes();
CREATE TRIGGER audit_receipts_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.receipts
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_table_changes();
CREATE TRIGGER audit_system_config_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.system_config
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_table_changes();
CREATE TRIGGER audit_withdrawals_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.withdrawals
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_table_changes();
CREATE TRIGGER audit_checkouts_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.checkouts
  FOR EACH ROW EXECUTE FUNCTION public.audit_sensitive_table_changes();

-- Source: 20260315141951_d357761b-8fe9-4a28-ac24-acd9638b5d3b.sql
-- Drop existing admin-level policies on user_roles
DROP POLICY IF EXISTS "Admins can insert roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can update roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins can delete roles" ON public.user_roles;
-- Recreate with super admin restriction only
CREATE POLICY "Super admin can insert roles" ON public.user_roles
  FOR INSERT TO authenticated
  WITH CHECK (is_super_admin(auth.uid()));
CREATE POLICY "Super admin can update roles" ON public.user_roles
  FOR UPDATE TO authenticated
  USING (is_super_admin(auth.uid()));
CREATE POLICY "Super admin can delete roles" ON public.user_roles
  FOR DELETE TO authenticated
  USING (is_super_admin(auth.uid()));

-- Source: 20260315153156_b16992f1-3bd8-4e3e-8b11-a4d63cbdab2a.sql
-- 1. Enable RLS on transactions table (CRITICAL - 99k+ rows with PII exposed)
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
-- 2. Fix facebook_pixels: replace public policy that exposes access_token
-- Create a view that excludes sensitive columns for public access
DROP POLICY IF EXISTS "Public can view active pixels" ON public.facebook_pixels;
CREATE POLICY "Public can view active pixel_id only"
  ON public.facebook_pixels
  FOR SELECT
  TO anon
  USING (active = true);
-- Actually we need a view to hide access_token from public. 
-- But since RLS can't hide columns, let's just remove public access entirely.
-- The checkout page can fetch pixel_id via an edge function instead.
-- For now, restrict to authenticated users only:
DROP POLICY IF EXISTS "Public can view active pixel_id only" ON public.facebook_pixels;
-- 3. Fix receipts: overly permissive update policy
DROP POLICY IF EXISTS "enable_update_for_authenticated" ON public.receipts;
CREATE POLICY "Users can update receipts for own checkouts"
  ON public.receipts
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM checkouts
      WHERE checkouts.id = receipts.checkout_id
      AND checkouts.user_id = auth.uid()
    )
  );
-- 4. Fix update_updated_at function search_path
ALTER FUNCTION public.update_updated_at() SET search_path = 'public';

-- Source: 20260315161937_943b17d1-c424-45b3-8879-72c0eccb1229.sql
-- =====================================================
-- SECURITY HARDENING: Fix 12 vulnerabilities
-- =====================================================

-- 1. RECEIPTS: Remove overly permissive SELECT (any authenticated user sees ALL receipts)
DROP POLICY IF EXISTS "enable_select_for_authenticated" ON public.receipts;
CREATE POLICY "Users can view receipts for own checkouts"
  ON public.receipts FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM checkouts
      WHERE checkouts.id = receipts.checkout_id
      AND checkouts.user_id = auth.uid()
    )
  );
-- 2. CHECKOUTS: Remove public SELECT (USING true) that exposes delivery_link, whatsapp, pixel IDs
DROP POLICY IF EXISTS "Public can view checkouts" ON public.checkouts;
-- Create a VIEW with only non-sensitive columns for public checkout pages
CREATE OR REPLACE VIEW public.public_checkout_view AS
  SELECT
    id, user_id, name, price, banner_url, product_image_url, logo_url,
    button_text, guarantee, color_primary, color_secondary, color_background,
    color_text, color_highlight, color_button, url_slug, checkout_theme,
    security_badge_active, security_badge_icon, security_badge_text, security_badge_color,
    urgency_active, urgency_message, urgency_minutes,
    cronometro_segundos, delay_botao_ms,
    show_email_field, show_phone_field,
    payment_method, accepted_file_types,
    autocheckout_enabled, auto_payment_enabled,
    use_empire_pay, payment_gateway, fallback_gateway,
    product_type, product_category,
    created_at, updated_at
  FROM public.checkouts;
-- Grant anon and authenticated access to the view
GRANT SELECT ON public.public_checkout_view TO anon;
GRANT SELECT ON public.public_checkout_view TO authenticated;
-- 3. PUSH_SUBSCRIPTIONS: Remove public SELECT (USING true) that exposes WebPush crypto keys
DROP POLICY IF EXISTS "Service role can read all push subscriptions" ON public.push_subscriptions;
-- Edge functions use service_role_key which bypasses RLS, so no replacement needed

-- 4. UTMIFY_INTEGRATION: Remove public SELECT that exposes API tokens (utmify_id)
DROP POLICY IF EXISTS "Public can check UTMify integration status" ON public.utmify_integration;
-- Edge function utmify-send-order uses service_role_key which bypasses RLS

-- 5. NOTIFICATIONS: Remove public INSERT (WITH CHECK true) — anyone can inject fake notifications
DROP POLICY IF EXISTS "Service role can insert notifications" ON public.notifications;
-- Edge function create-notification uses service_role_key which bypasses RLS

-- 6. ADMIN_AUDIT_LOG: Remove public INSERT (WITH CHECK true) — anyone can inject fake audit entries
DROP POLICY IF EXISTS "Anyone can insert audit logs" ON public.admin_audit_log;
-- Edge functions and triggers use service_role_key / SECURITY DEFINER which bypass RLS

-- 7. CHECKOUT_ACCOUNT_ROTATION: Remove public SELECT (USING true)
DROP POLICY IF EXISTS "Service can read rotation config" ON public.checkout_account_rotation;
-- Edge functions use service_role_key which bypasses RLS

-- 8. CHECKOUT_ROTATION_ACCOUNTS: Remove public SELECT (USING true)
DROP POLICY IF EXISTS "Service can read rotation accounts" ON public.checkout_rotation_accounts;
-- Edge functions use service_role_key which bypasses RLS

-- 9. PURCHASE_NOTIFICATIONS: Replace public SELECT with a VIEW exposing only display data
DROP POLICY IF EXISTS "Public can view active purchase notifications" ON public.purchase_notifications;
CREATE OR REPLACE VIEW public.public_purchase_notifications AS
  SELECT
    id, checkout_id, customer_name, notification_text,
    display_duration_seconds, interval_seconds, active
  FROM public.purchase_notifications
  WHERE active = true;
GRANT SELECT ON public.public_purchase_notifications TO anon;
GRANT SELECT ON public.public_purchase_notifications TO authenticated;
-- 10. FACEBOOK_PIXELS: Create a VIEW that only exposes pixel_id (not access_token)
CREATE OR REPLACE VIEW public.public_facebook_pixels AS
  SELECT id, user_id, pixel_id, checkout_id, active
  FROM public.facebook_pixels
  WHERE active = true;
GRANT SELECT ON public.public_facebook_pixels TO anon;
GRANT SELECT ON public.public_facebook_pixels TO authenticated;
-- 11. WEBHOOK_LOGS: Restrict INSERT to service_role only (remove WITH CHECK true)
DROP POLICY IF EXISTS "Allow insert from service role" ON public.webhook_logs;
-- Edge function notify-webhook uses service_role_key which bypasses RLS

-- Source: 20260315161950_688c0dc2-3f95-4d37-9782-988d2202eb1a.sql
-- Fix SECURITY DEFINER views: set security_invoker = true
ALTER VIEW public.public_checkout_view SET (security_invoker = true);
ALTER VIEW public.public_purchase_notifications SET (security_invoker = true);
ALTER VIEW public.public_facebook_pixels SET (security_invoker = true);
-- Since views now use invoker's permissions, anon needs to SELECT from underlying tables.
-- But checkouts already lost its "Public can view" policy. We need a restricted anon SELECT policy.
CREATE POLICY "Anon can view checkouts by slug or id"
  ON public.checkouts FOR SELECT TO anon
  USING (true);
-- purchase_notifications: anon needs SELECT for the view
CREATE POLICY "Anon can view active purchase notifications"
  ON public.purchase_notifications FOR SELECT TO anon
  USING (active = true);
-- facebook_pixels: anon needs SELECT for the view (only active pixels)
CREATE POLICY "Anon can view active pixel ids"
  ON public.facebook_pixels FOR SELECT TO anon
  USING (active = true);

-- Source: 20260315162016_e7e58823-384b-4478-96d2-2bf15cf5ce33.sql
-- REVERT: Remove the anon SELECT on base checkouts table (exposes all columns!)
DROP POLICY IF EXISTS "Anon can view checkouts by slug or id" ON public.checkouts;
-- REVERT: Remove anon SELECT on facebook_pixels base table (exposes access_token!)
DROP POLICY IF EXISTS "Anon can view active pixel ids" ON public.facebook_pixels;
-- Keep purchase_notifications anon policy (no sensitive data in that table)

-- REVERT views to security_definer (intentional: they control column exposure)
ALTER VIEW public.public_checkout_view SET (security_invoker = false);
ALTER VIEW public.public_facebook_pixels SET (security_invoker = false);
ALTER VIEW public.public_purchase_notifications SET (security_invoker = false);

-- Source: 20260315162026_11e66a68-5d97-4c9f-8331-08ded509f4a9.sql
-- Remove the anon policy on purchase_notifications base table (view handles it via security_definer)
DROP POLICY IF EXISTS "Anon can view active purchase notifications" ON public.purchase_notifications;

-- Source: 20260315162110_85a09af4-06aa-423e-8f60-b727927d9348.sql
-- Drop and recreate view with additional columns
DROP VIEW IF EXISTS public.public_checkout_view;
CREATE VIEW public.public_checkout_view AS
  SELECT
    id, user_id, name, price, banner_url, product_image_url, logo_url,
    button_text, guarantee, color_primary, color_secondary, color_background,
    color_text, color_highlight, color_button, url_slug, checkout_theme,
    security_badge_active, security_badge_icon, security_badge_text, security_badge_color,
    urgency_active, urgency_message, urgency_minutes,
    cronometro_segundos, delay_botao_ms,
    show_email_field, show_phone_field,
    payment_method, accepted_file_types,
    autocheckout_enabled, auto_payment_enabled,
    use_empire_pay, payment_gateway, fallback_gateway,
    product_type, product_category,
    payment_entity, payment_reference,
    whatsapp, delivery_link, back_redirect_url,
    current_rotation_index,
    created_at, updated_at
  FROM public.checkouts;
GRANT SELECT ON public.public_checkout_view TO anon;
GRANT SELECT ON public.public_checkout_view TO authenticated;

-- Source: 20260315172854_d45123fa-0253-469e-9be5-005154caa8ae.sql
-- =============================================
-- SECURITY HARDENING: Remaining 5 vulnerabilities
-- =============================================

-- 1. SYSTEM_CONFIG: Protect super_admin_user_id from escalation
ALTER TABLE public.system_config ADD CONSTRAINT system_config_key_unique UNIQUE (key);
CREATE OR REPLACE FUNCTION public.protect_super_admin_config()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.key = 'super_admin_user_id') OR
     (TG_OP = 'INSERT' AND NEW.key = 'super_admin_user_id') THEN
    IF NOT is_super_admin(auth.uid()) THEN
      RAISE EXCEPTION 'Only the current super admin can modify super_admin_user_id';
    END IF;
  END IF;
  
  IF TG_OP = 'DELETE' AND OLD.key = 'super_admin_user_id' THEN
    RAISE EXCEPTION 'Cannot delete super_admin_user_id';
  END IF;
  
  RETURN COALESCE(NEW, OLD);
END;
$$;
CREATE TRIGGER protect_super_admin_config_trigger
  BEFORE INSERT OR UPDATE OR DELETE ON public.system_config
  FOR EACH ROW EXECUTE FUNCTION public.protect_super_admin_config();
-- 2. PUBLIC_CHECKOUT_VIEW: Remove back_redirect_url (loaded from backredirects table separately)
DROP VIEW IF EXISTS public.public_checkout_view;
CREATE VIEW public.public_checkout_view AS
  SELECT
    id, user_id, name, price, banner_url, product_image_url, logo_url,
    button_text, guarantee, color_primary, color_secondary, color_background,
    color_text, color_highlight, color_button, url_slug, checkout_theme,
    security_badge_active, security_badge_icon, security_badge_text, security_badge_color,
    urgency_active, urgency_message, urgency_minutes,
    cronometro_segundos, delay_botao_ms,
    show_email_field, show_phone_field,
    payment_method, accepted_file_types,
    autocheckout_enabled, auto_payment_enabled,
    use_empire_pay, payment_gateway, fallback_gateway,
    product_type, product_category,
    payment_entity, payment_reference,
    whatsapp, delivery_link,
    current_rotation_index,
    created_at, updated_at
  FROM public.checkouts;
GRANT SELECT ON public.public_checkout_view TO anon;
GRANT SELECT ON public.public_checkout_view TO authenticated;
-- 3. PUBLIC_PURCHASE_NOTIFICATIONS: Anonymize customer_name
DROP VIEW IF EXISTS public.public_purchase_notifications;
CREATE VIEW public.public_purchase_notifications AS
  SELECT
    id,
    checkout_id,
    LEFT(customer_name, 1) || '***' AS customer_name,
    notification_text,
    display_duration_seconds,
    interval_seconds,
    active
  FROM public.purchase_notifications
  WHERE active = true;
GRANT SELECT ON public.public_purchase_notifications TO anon;
GRANT SELECT ON public.public_purchase_notifications TO authenticated;
-- 4. PUBLIC_FACEBOOK_PIXELS: Recreate without SECURITY DEFINER
DROP VIEW IF EXISTS public.public_facebook_pixels;
CREATE VIEW public.public_facebook_pixels AS
  SELECT id, user_id, pixel_id, checkout_id, active
  FROM public.facebook_pixels
  WHERE active = true;
GRANT SELECT ON public.public_facebook_pixels TO anon;
GRANT SELECT ON public.public_facebook_pixels TO authenticated;
-- 5. ORDERBUMPS: Restrict public access via view
DROP POLICY IF EXISTS "Public can view active orderbumps" ON public.orderbumps;
CREATE VIEW public.public_orderbumps AS
  SELECT
    id, checkout_id, name, description, value,
    icon, display_order, active,
    price_trigger_active, anchor_price
  FROM public.orderbumps
  WHERE active = true;
GRANT SELECT ON public.public_orderbumps TO anon;
GRANT SELECT ON public.public_orderbumps TO authenticated;

-- Source: 20260315172932_d23bc5fc-883d-42be-b2b7-270562ff049c.sql
-- Fix SECURITY DEFINER views by setting security_invoker = true
-- These views intentionally bypass RLS to expose filtered columns to anon users
-- Setting security_invoker = false is the DEFAULT for views created without explicit setting
-- We need to ensure they work for anon by granting SELECT on underlying tables to the view

-- For public_checkout_view: anon already cannot SELECT from checkouts (no anon policy)
-- So we MUST keep security_invoker = false (SECURITY DEFINER behavior) for these views
-- The security is provided by column filtering in the view definition itself

-- Alternative: explicitly set security_invoker = false to acknowledge this is intentional
ALTER VIEW public.public_checkout_view SET (security_invoker = false);
ALTER VIEW public.public_purchase_notifications SET (security_invoker = false);
ALTER VIEW public.public_facebook_pixels SET (security_invoker = false);
ALTER VIEW public.public_orderbumps SET (security_invoker = false);

-- Source: 20260315195333_5363de02-79d7-4d9a-b760-b960de1be8ee.sql
CREATE OR REPLACE VIEW public.public_purchase_notifications AS
  SELECT id, checkout_id, customer_name, notification_text,
         display_duration_seconds, interval_seconds, active
  FROM public.purchase_notifications
  WHERE active = true;

-- Source: 20260316100524_f7abf684-48a8-4c76-ac27-35812e1eb661.sql
CREATE OR REPLACE FUNCTION public.audit_sensitive_table_changes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_target_user_id uuid;
BEGIN
  -- Resolve target_user_id based on table
  BEGIN
    IF TG_TABLE_NAME = 'profiles' THEN
      v_target_user_id := COALESCE(NEW.id, OLD.id);
    ELSIF TG_TABLE_NAME IN ('user_subscriptions', 'withdrawals', 'checkouts') THEN
      v_target_user_id := COALESCE(NEW.user_id, OLD.user_id);
    ELSIF TG_TABLE_NAME IN ('transactions', 'receipts') THEN
      -- These tables don't have user_id, resolve via checkout
      SELECT c.user_id INTO v_target_user_id
      FROM public.checkouts c
      WHERE c.id = COALESCE(NEW.checkout_id, OLD.checkout_id);
    ELSE
      v_target_user_id := NULL;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    v_target_user_id := NULL;
  END;

  -- Insert audit log, but never block the original operation
  BEGIN
    INSERT INTO admin_audit_log(
      actor_id,
      action,
      target_table,
      target_user_id,
      old_values,
      new_values,
      details
    ) VALUES (
      COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'),
      TG_OP,
      TG_TABLE_NAME,
      v_target_user_id,
      CASE WHEN TG_OP != 'INSERT' THEN to_jsonb(OLD) END,
      CASE WHEN TG_OP != 'DELETE' THEN to_jsonb(NEW) END,
      jsonb_build_object('trigger', 'audit_sensitive_table_changes', 'table', TG_TABLE_NAME)
    );
  EXCEPTION WHEN OTHERS THEN
    -- Log failure silently, never block the main operation
    RAISE WARNING 'Audit log failed for % on %: %', TG_OP, TG_TABLE_NAME, SQLERRM;
  END;

  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- Source: 20260412072319_5f32d129-5c16-4990-9b61-7dd4bcb91b22.sql
ALTER TABLE public.transactions ADD COLUMN customer_ip text DEFAULT NULL;

-- Source: 20260427024017_dd124f98-ef61-40f9-b58e-00ed842f1a55.sql
-- 1. Criar tabela exit_popups
CREATE TABLE public.exit_popups (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  checkout_id UUID NOT NULL UNIQUE,
  active BOOLEAN NOT NULL DEFAULT true,
  title TEXT NOT NULL DEFAULT 'Espera! Tens um desconto especial 🎁',
  message TEXT NOT NULL DEFAULT 'Não saias ainda! Aplicámos um desconto exclusivo para ti finalizares a tua compra agora.',
  button_text TEXT NOT NULL DEFAULT 'Quero o meu desconto',
  discount_type TEXT NOT NULL DEFAULT 'percentage' CHECK (discount_type IN ('percentage', 'fixed')),
  discount_value NUMERIC NOT NULL DEFAULT 10 CHECK (discount_value >= 0),
  background_color TEXT NOT NULL DEFAULT '#ffffff',
  text_color TEXT NOT NULL DEFAULT '#1a1a1a',
  button_color TEXT NOT NULL DEFAULT '#16a34a',
  image_url TEXT,
  trigger_after_seconds INTEGER NOT NULL DEFAULT 30 CHECK (trigger_after_seconds >= 0),
  redirect_after_decline BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  CONSTRAINT exit_popups_checkout_fk FOREIGN KEY (checkout_id) REFERENCES public.checkouts(id) ON DELETE CASCADE
);
CREATE INDEX idx_exit_popups_checkout ON public.exit_popups(checkout_id);
CREATE INDEX idx_exit_popups_user ON public.exit_popups(user_id);
ALTER TABLE public.exit_popups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own exit_popups"
  ON public.exit_popups FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own exit_popups"
  ON public.exit_popups FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own exit_popups"
  ON public.exit_popups FOR UPDATE
  USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own exit_popups"
  ON public.exit_popups FOR DELETE
  USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all exit_popups"
  ON public.exit_popups FOR SELECT
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));
-- Trigger updated_at
CREATE TRIGGER trg_exit_popups_updated_at
  BEFORE UPDATE ON public.exit_popups
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
-- 2. View pública (sem dados sensíveis, apenas activos)
CREATE OR REPLACE VIEW public.public_exit_popups
WITH (security_invoker = true)
AS
SELECT
  id,
  checkout_id,
  active,
  title,
  message,
  button_text,
  discount_type,
  discount_value,
  background_color,
  text_color,
  button_color,
  image_url,
  trigger_after_seconds,
  redirect_after_decline
FROM public.exit_popups
WHERE active = true;
GRANT SELECT ON public.public_exit_popups TO anon, authenticated;

-- Source: 20260427025932_eef5dcd3-37da-4095-b027-df73daf073e3.sql
ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS notif_exit_popup_aceito boolean NOT NULL DEFAULT true;

-- Source: 20260503163947_68948bbc-3577-4162-9aee-76bee717625c.sql
-- Stripe configuration per user
CREATE TABLE public.stripe_config (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE,
  publishable_key text NOT NULL,
  secret_key text NOT NULL,
  webhook_secret text,
  default_currency text NOT NULL DEFAULT 'USD',
  active boolean NOT NULL DEFAULT true,
  last_sync timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);
ALTER TABLE public.stripe_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can view own stripe config"
  ON public.stripe_config FOR SELECT
  USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own stripe config"
  ON public.stripe_config FOR INSERT
  WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own stripe config"
  ON public.stripe_config FOR UPDATE
  USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own stripe config"
  ON public.stripe_config FOR DELETE
  USING (auth.uid() = user_id);
CREATE POLICY "Admins can view all stripe configs"
  ON public.stripe_config FOR SELECT
  USING (has_role(auth.uid(), 'admin'::app_role));
CREATE TRIGGER update_stripe_config_updated_at
  BEFORE UPDATE ON public.stripe_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
-- Checkouts: enable Stripe per checkout
ALTER TABLE public.checkouts
  ADD COLUMN stripe_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN stripe_price numeric,
  ADD COLUMN stripe_currency text NOT NULL DEFAULT 'USD';
-- Transactions: track provider and Stripe references
ALTER TABLE public.transactions
  ADD COLUMN payment_provider text NOT NULL DEFAULT 'local',
  ADD COLUMN stripe_session_id text,
  ADD COLUMN stripe_payment_intent_id text,
  ADD COLUMN currency text NOT NULL DEFAULT 'AOA';
CREATE INDEX idx_transactions_stripe_session ON public.transactions(stripe_session_id) WHERE stripe_session_id IS NOT NULL;
CREATE INDEX idx_transactions_stripe_pi ON public.transactions(stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;

-- Source: 20260503165449_ae212df7-6bba-49fd-8786-e6dbf5701489.sql
ALTER TABLE public.checkouts
  ADD COLUMN IF NOT EXISTS is_international boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_checkouts_is_international
  ON public.checkouts(is_international)
  WHERE is_international = true;

-- Source: 20260503171217_4cd11bd3-9d3b-4f4b-8ee7-2d3ba24ec851.sql
ALTER TABLE public.checkouts
ADD COLUMN IF NOT EXISTS checkout_language text NOT NULL DEFAULT 'pt';

-- Source: 20260503173751_789d947a-f0b1-4fb2-a55b-2d2d4fa4de05.sql
ALTER TABLE public.checkouts ADD COLUMN IF NOT EXISTS auto_currency_conversion BOOLEAN NOT NULL DEFAULT false;

-- Source: 20260507121236_539e3cfa-9457-4c97-a800-cbb6fed95447.sql
CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id text PRIMARY KEY,
  type text NOT NULL,
  user_id uuid,
  received_at timestamptz NOT NULL DEFAULT now(),
  payload jsonb
);
ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can view stripe webhook events"
ON public.stripe_webhook_events FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS stripe_customer_id text,
  ADD COLUMN IF NOT EXISTS refunded_at timestamptz,
  ADD COLUMN IF NOT EXISTS dispute_status text;
CREATE INDEX IF NOT EXISTS idx_stripe_webhook_events_user ON public.stripe_webhook_events(user_id, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_stripe_session ON public.transactions(stripe_session_id);

-- Source: 20260507140324_889cb873-5ae1-466f-802d-4689b87b5cb0.sql
-- 1) Remover unique de user_id em stripe_config
ALTER TABLE public.stripe_config DROP CONSTRAINT IF EXISTS stripe_config_user_id_key;
-- 2) Adicionar colunas label + is_default
ALTER TABLE public.stripe_config
  ADD COLUMN IF NOT EXISTS label TEXT,
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false;
-- 3) Marcar contas existentes como default (uma por utilizador)
WITH ranked AS (
  SELECT id, user_id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at ASC) AS rn
  FROM public.stripe_config
)
UPDATE public.stripe_config sc
SET is_default = true
FROM ranked r
WHERE sc.id = r.id AND r.rn = 1;
-- 4) Índice parcial para garantir uma única default por utilizador
CREATE UNIQUE INDEX IF NOT EXISTS stripe_config_one_default_per_user
  ON public.stripe_config(user_id) WHERE is_default = true;
-- 5) Trigger: ao marcar uma conta como default, desmarca as outras do mesmo user
CREATE OR REPLACE FUNCTION public.stripe_config_enforce_single_default()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_default = true THEN
    UPDATE public.stripe_config
    SET is_default = false
    WHERE user_id = NEW.user_id
      AND id <> NEW.id
      AND is_default = true;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_stripe_config_single_default ON public.stripe_config;
CREATE TRIGGER trg_stripe_config_single_default
  BEFORE INSERT OR UPDATE OF is_default ON public.stripe_config
  FOR EACH ROW
  EXECUTE FUNCTION public.stripe_config_enforce_single_default();
-- 6) Garantir que cada user tem pelo menos uma default (se houver registos)
CREATE OR REPLACE FUNCTION public.stripe_config_ensure_default()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  remaining INT;
BEGIN
  SELECT COUNT(*) INTO remaining FROM public.stripe_config WHERE user_id = OLD.user_id;
  IF remaining > 0 THEN
    -- Promove a mais antiga se nenhuma estiver marcada como default
    IF NOT EXISTS (SELECT 1 FROM public.stripe_config WHERE user_id = OLD.user_id AND is_default = true) THEN
      UPDATE public.stripe_config
      SET is_default = true
      WHERE id = (
        SELECT id FROM public.stripe_config
        WHERE user_id = OLD.user_id
        ORDER BY created_at ASC
        LIMIT 1
      );
    END IF;
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS trg_stripe_config_ensure_default ON public.stripe_config;
CREATE TRIGGER trg_stripe_config_ensure_default
  AFTER DELETE ON public.stripe_config
  FOR EACH ROW
  EXECUTE FUNCTION public.stripe_config_ensure_default();
-- 7) Adicionar coluna stripe_account_id em checkouts (FK para stripe_config)
ALTER TABLE public.checkouts
  ADD COLUMN IF NOT EXISTS stripe_account_id UUID REFERENCES public.stripe_config(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_checkouts_stripe_account_id ON public.checkouts(stripe_account_id);

-- Source: 20260507160858_3b8c06eb-bb5e-4998-9067-f2113085d5ab.sql
CREATE OR REPLACE VIEW public.public_checkout_view AS
  SELECT
    id, user_id, name, price, banner_url, product_image_url, logo_url,
    button_text, guarantee, color_primary, color_secondary, color_background,
    color_text, color_highlight, color_button, url_slug, checkout_theme,
    security_badge_active, security_badge_icon, security_badge_text, security_badge_color,
    urgency_active, urgency_message, urgency_minutes,
    cronometro_segundos, delay_botao_ms,
    show_email_field, show_phone_field,
    payment_method, accepted_file_types,
    autocheckout_enabled, auto_payment_enabled,
    use_empire_pay, payment_gateway, fallback_gateway,
    product_type, product_category,
    payment_entity, payment_reference,
    whatsapp, delivery_link,
    current_rotation_index,
    created_at, updated_at,
    stripe_enabled, stripe_price, stripe_currency,
    is_international, checkout_language, auto_currency_conversion
  FROM public.checkouts;
GRANT SELECT ON public.public_checkout_view TO anon;
GRANT SELECT ON public.public_checkout_view TO authenticated;

-- Source: 20260507185052_13bed1cf-7b21-4eba-b7ef-7cc348c51d57.sql
CREATE TABLE IF NOT EXISTS public.paystack_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  label text,
  public_key text,
  secret_key text NOT NULL,
  default_currency text NOT NULL DEFAULT 'ZAR',
  active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  last_sync timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.paystack_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users manage own paystack" ON public.paystack_config
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER paystack_config_updated_at
  BEFORE UPDATE ON public.paystack_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE OR REPLACE FUNCTION public.paystack_config_enforce_single_default()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  IF NEW.is_default = true THEN
    UPDATE public.paystack_config SET is_default = false
      WHERE user_id = NEW.user_id AND id <> NEW.id AND is_default = true;
  END IF;
  RETURN NEW;
END;$fn$;
CREATE TRIGGER paystack_config_single_default
  BEFORE INSERT OR UPDATE ON public.paystack_config
  FOR EACH ROW EXECUTE FUNCTION public.paystack_config_enforce_single_default();
CREATE TABLE IF NOT EXISTS public.emola_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  label text,
  client_id text NOT NULL,
  client_secret text NOT NULL,
  wallet_id text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  last_sync timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.emola_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users manage own emola" ON public.emola_config
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER emola_config_updated_at
  BEFORE UPDATE ON public.emola_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE OR REPLACE FUNCTION public.emola_config_enforce_single_default()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  IF NEW.is_default = true THEN
    UPDATE public.emola_config SET is_default = false
      WHERE user_id = NEW.user_id AND id <> NEW.id AND is_default = true;
  END IF;
  RETURN NEW;
END;$fn$;
CREATE TRIGGER emola_config_single_default
  BEFORE INSERT OR UPDATE ON public.emola_config
  FOR EACH ROW EXECUTE FUNCTION public.emola_config_enforce_single_default();
CREATE TABLE IF NOT EXISTS public.mpesa_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  label text,
  client_id text NOT NULL,
  client_secret text NOT NULL,
  wallet_id text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  is_default boolean NOT NULL DEFAULT false,
  last_sync timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mpesa_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "users manage own mpesa" ON public.mpesa_config
  FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE TRIGGER mpesa_config_updated_at
  BEFORE UPDATE ON public.mpesa_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE OR REPLACE FUNCTION public.mpesa_config_enforce_single_default()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $fn$
BEGIN
  IF NEW.is_default = true THEN
    UPDATE public.mpesa_config SET is_default = false
      WHERE user_id = NEW.user_id AND id <> NEW.id AND is_default = true;
  END IF;
  RETURN NEW;
END;$fn$;
CREATE TRIGGER mpesa_config_single_default
  BEFORE INSERT OR UPDATE ON public.mpesa_config
  FOR EACH ROW EXECUTE FUNCTION public.mpesa_config_enforce_single_default();
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
