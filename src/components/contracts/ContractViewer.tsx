import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/LazyAuthContext";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { FileCheck } from "lucide-react";
import ResponsiveSignaturePad from "@/components/intake/ResponsiveSignaturePad";

interface ContractTemplate {
  id: string;
  name: string;
  slug: string;
  content: string;
  contract_type: string;
  requires_signature: boolean;
  version: number;
}

interface ContractViewerProps {
  template: ContractTemplate;
  onSigned?: () => void;
  readOnly?: boolean;
  existingSignature?: string | null;
  existingSignerCapacity?: 'adult' | 'guardian' | null;
  existingMinorName?: string | null;
}

export default function ContractViewer({
  template,
  onSigned,
  readOnly = false,
  existingSignature,
  existingSignerCapacity = null,
  existingMinorName = null,
}: ContractViewerProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [agreed, setAgreed] = useState(false);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [signerCapacity, setSignerCapacity] = useState<'adult' | 'guardian' | ''>('');
  const [minorName, setMinorName] = useState('');

  const signContractMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Not authenticated");
      const { data, error } = await supabase
        .from("member_contracts")
        .insert({
          user_id: user.id,
          template_id: template.id,
          template_version: template.version,
          signature_data: signatureData,
          signer_capacity: signerCapacity || null,
          minor_name: signerCapacity === 'guardian' ? minorName.trim() : null,
          ip_address: null,
          user_agent: navigator.userAgent,
          metadata: {
            signed_from: window.location.pathname,
            browser: navigator.userAgent,
          },
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["member-contracts"] });
      queryClient.invalidateQueries({ queryKey: ["unsigned-contracts"] });
      toast.success(`${template.name} signed successfully!`);
      onSigned?.();
    },
    onError: (error) => {
      const code = (error as { code?: string }).code;
      toast.error(code === "P0001" ? error.message : code === "23505" ? "You have already signed this document." : "We could not record your signature. Please try again.");
      if (code === "P0001" || code === "23505") {
        queryClient.invalidateQueries({ queryKey: ["member-contracts"] });
        queryClient.invalidateQueries({ queryKey: ["unsigned-contracts"] });
      }
    },
  });

  const canSign = agreed && Boolean(signerCapacity) && (signerCapacity !== 'guardian' || Boolean(minorName.trim())) && (!template.requires_signature || signatureData);

  const renderContent = (content: string) => content.split("\n").map((line, index) => {
    if (line.startsWith("# ")) return <h1 key={index} className="mb-4 mt-6 text-2xl font-bold">{line.substring(2)}</h1>;
    if (line.startsWith("## ")) return <h2 key={index} className="mb-3 mt-5 text-xl font-semibold">{line.substring(3)}</h2>;
    if (line.startsWith("- ")) return <li key={index} className="ml-6 list-disc">{line.substring(2)}</li>;
    if (line.startsWith("**") && line.endsWith("**")) return <p key={index} className="my-2 font-bold">{line.slice(2, -2)}</p>;
    if (line.trim() === "") return <br key={index} />;
    return <p key={index} className="my-2">{line}</p>;
  });

  const getTypeBadge = () => {
    switch (template.contract_type) {
      case "waiver": return <Badge variant="destructive">Waiver</Badge>;
      case "agreement": return <Badge variant="secondary">Agreement</Badge>;
      case "terms": return <Badge>Terms</Badge>;
      default: return <Badge variant="outline">{template.contract_type}</Badge>;
    }
  };

  return (
    <Card className="mx-auto w-full min-w-0 max-w-3xl">
      <CardHeader className="p-4 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-xl">{template.name}</CardTitle>
          <div className="flex shrink-0 items-center gap-2">{getTypeBadge()}<span className="text-sm text-muted-foreground">v{template.version}</span></div>
        </div>
      </CardHeader>
      <CardContent className="min-w-0 space-y-6 p-4 sm:p-6">
        <ScrollArea className="h-[400px] rounded-lg border bg-muted/30 p-5 sm:p-6">
          <div className="prose prose-sm max-w-none">{renderContent(template.content)}</div>
        </ScrollArea>

        {readOnly && (
          <p className="text-sm text-muted-foreground">
            {existingSignerCapacity === 'guardian'
              ? `Signed by a parent/legal guardian for ${existingMinorName || 'the named minor'}.`
              : existingSignerCapacity === 'adult' ? 'Signed by an adult participant.' : 'Signed before signer-capacity recording was added.'}
          </p>
        )}

        {!readOnly && (
          <>
            <fieldset className="space-y-3 rounded-lg border p-4">
              <legend className="px-1 text-base font-medium">Who are you signing for?</legend>
              <RadioGroup value={signerCapacity} onValueChange={value => setSignerCapacity(value as 'adult' | 'guardian')} className="space-y-3">
                <div className="flex items-start gap-3">
                  <RadioGroupItem id="signer-adult" value="adult" className="mt-1" />
                  <Label htmlFor="signer-adult" className="text-sm font-normal leading-relaxed">I am at least 18 years old and legally competent to sign for myself.</Label>
                </div>
                <div className="flex items-start gap-3">
                  <RadioGroupItem id="signer-guardian" value="guardian" className="mt-1" />
                  <Label htmlFor="signer-guardian" className="text-sm font-normal leading-relaxed">I am the parent or legal guardian signing for a minor participant.</Label>
                </div>
              </RadioGroup>
              {signerCapacity === 'guardian' && (
                <div className="space-y-2 pt-2">
                  <Label htmlFor="minor-name">Minor participant's full name</Label>
                  <Input id="minor-name" value={minorName} onChange={event => setMinorName(event.target.value)} maxLength={200} autoComplete="off" />
                </div>
              )}
            </fieldset>

            {template.requires_signature && (
              <div className="space-y-2">
                <Label className="text-base font-medium">Your Signature</Label>
                <ResponsiveSignaturePad onSignatureChange={setSignatureData} />
              </div>
            )}

            <div className="flex items-start gap-3 rounded-lg bg-muted p-4">
              <Checkbox id="agree" checked={agreed} onCheckedChange={checked => setAgreed(checked === true)} />
              <Label htmlFor="agree" className="cursor-pointer text-sm leading-relaxed">
                I have read and understand this {template.contract_type}, agree to its terms, and certify that my adult or parent/legal guardian selection is correct.
              </Label>
            </div>
          </>
        )}

        {readOnly && existingSignature && (
          <div className="space-y-2">
            <Label className="text-base font-medium">Signature on File</Label>
            <div className="rounded-lg border bg-white p-4"><img src={existingSignature} alt="Signature" className="mx-auto max-h-[100px]" /></div>
          </div>
        )}
      </CardContent>

      {!readOnly && (
        <CardFooter className="p-4 sm:p-6">
          <Button onClick={() => signContractMutation.mutate()} disabled={!canSign || signContractMutation.isPending} loading={signContractMutation.isPending} loadingText="Signing…" className="w-full" size="lg">
            <FileCheck className="h-4 w-4" />Sign {template.name}
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
