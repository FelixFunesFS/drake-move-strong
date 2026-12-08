import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { SEO } from '@/components/SEO';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { AppearanceControl } from '@/components/theme/AppearanceControl';
import { toast } from 'sonner';
import { Loader2, Save } from 'lucide-react';
import AppInstall from '@/components/member/AppInstall';
import PrivacyCard from '@/components/member/PrivacyCard';

interface ProfileData {
  first_name: string;
  last_name: string;
  phone: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  health_notes: string;
}

export default function MemberProfile() {
  const { user, profile } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  
  const [formData, setFormData] = useState<ProfileData>({
    first_name: '',
    last_name: '',
    phone: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    health_notes: '',
  });

  useEffect(() => {
    if (user) {
      fetchProfile();
    }
  }, [user]);

  const fetchProfile = async () => {
    if (!user) return;
    
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setFormData({
          first_name: data.first_name || '',
          last_name: data.last_name || '',
          phone: data.phone || '',
          emergency_contact_name: data.emergency_contact_name || '',
          emergency_contact_phone: data.emergency_contact_phone || '',
          health_notes: data.health_notes || '',
        });
      }
    } catch (error) {
      console.error('Error fetching profile:', error);
      toast.error('Failed to load profile');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setIsSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          first_name: formData.first_name.trim(),
          last_name: formData.last_name.trim(),
          phone: formData.phone.trim(),
          emergency_contact_name: formData.emergency_contact_name.trim(),
          emergency_contact_phone: formData.emergency_contact_phone.trim(),
          health_notes: formData.health_notes.trim(),
        })
        .eq('id', user.id);

      if (error) throw error;

      toast.success('Profile updated successfully');
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error('Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handleChange = (field: keyof ProfileData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  if (isLoading) {
    return (
      <>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </>
    );
  }

  return (
    <>
      <SEO 
        title="Edit Profile" 
        description="Update your Drake Fitness member profile, emergency contact, and health information."
        canonical="https://www.drake.fitness/member/profile"
      />
      
      <>
        <div className="space-y-8">
          <div>
            <h1 className="font-hero text-3xl md:text-4xl uppercase">Your Profile</h1>
            <p className="text-muted-foreground mt-1">
              Keep your information up to date
            </p>
          </div>

          <Tabs defaultValue="details"><TabsList aria-label="Profile views" className="grid h-auto w-full grid-cols-2"><TabsTrigger value="details" className="min-h-11">My details</TabsTrigger><TabsTrigger value="settings" className="min-h-11">App & privacy</TabsTrigger></TabsList><TabsContent value="details" className="mt-5">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Personal Information */}
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="font-hero text-xl uppercase">Personal Information</CardTitle>
                <CardDescription>
                  Your basic contact details
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="first_name">First Name</Label>
                    <Input
                      id="first_name"
                      value={formData.first_name}
                      onChange={(e) => handleChange('first_name', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="last_name">Last Name</Label>
                    <Input
                      id="last_name"
                      value={formData.last_name}
                      onChange={(e) => handleChange('last_name', e.target.value)}
                    />
                  </div>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={profile?.email || ''}
                    disabled
                    className="bg-muted"
                  />
                  <p className="text-xs text-muted-foreground">
                    Email cannot be changed
                  </p>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number</Label>
                  <Input
                    id="phone"
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => handleChange('phone', e.target.value)}
                  />
                </div>
              </CardContent>
            </Card>

            <Accordion type="multiple"><AccordionItem value="emergency"><AccordionTrigger>Emergency contact</AccordionTrigger><AccordionContent>
              <div className="pb-3">
                <h2 className="sr-only">Emergency Contact</h2>
                <p className="text-sm text-muted-foreground">
                  Who should we contact in case of emergency?
                </p>
              </div>
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="emergency_name">Contact Name</Label>
                    <Input
                      id="emergency_name"
                      value={formData.emergency_contact_name}
                      onChange={(e) => handleChange('emergency_contact_name', e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="emergency_phone">Contact Phone</Label>
                    <Input
                      id="emergency_phone"
                      type="tel"
                      value={formData.emergency_contact_phone}
                      onChange={(e) => handleChange('emergency_contact_phone', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </AccordionContent></AccordionItem><AccordionItem value="health"><AccordionTrigger>Health information</AccordionTrigger><AccordionContent>
              <div className="pb-3">
                <h2 className="sr-only">Health Information</h2>
                <p className="text-sm text-muted-foreground">
                  Any injuries, limitations, or health conditions our coaches should know about
                </p>
              </div>
              <div>
                <div className="space-y-2">
                  <Label htmlFor="health_notes">Health Notes</Label>
                  <Textarea
                    id="health_notes"
                    value={formData.health_notes}
                    onChange={(e) => handleChange('health_notes', e.target.value)}
                    placeholder="E.g., Lower back issues, knee replacement, high blood pressure..."
                    rows={4}
                  />
                  <p className="text-xs text-muted-foreground">
                    This information is confidential and only visible to coaches
                  </p>
                </div>
              </div>
            </AccordionContent></AccordionItem></Accordion>

            {/* Save Button */}
            <div className="flex justify-end">
              <Button type="submit" disabled={isSaving} size="lg">
                {isSaving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          </form>
          </TabsContent><TabsContent value="settings" className="mt-5 space-y-5"><AppInstall />
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="font-hero text-xl uppercase">Appearance</CardTitle>
              <CardDescription>
                Choose Light or Dark for your member account.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AppearanceControl className="max-w-sm" />
            </CardContent>
          </Card>
          {user && <PrivacyCard userId={user.id} />}
          </TabsContent></Tabs>
        </div>
      </>
    </>
  );
}
