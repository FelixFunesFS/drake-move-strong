import { useAuth } from '@/contexts/LazyAuthContext';
import { SEO } from '@/components/SEO';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, Clock, User, CreditCard, LogOut } from 'lucide-react';
import MemberLayout from '@/components/member/MemberLayout';
import { useBillingData } from '@/hooks/useBillingData';
import { supabase } from '@/integrations/supabase/client';

export default function MemberDashboard() {
  const { profile, user, signOut } = useAuth();
  const { data: billing } = useBillingData(user?.id);
  const { data: upcomingBookings } = useQuery({
    queryKey: ['member-upcoming-bookings-count', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const nowIso = new Date().toISOString();
      const { data, error } = await supabase
        .from('bookings')
        .select('id, class_schedules!inner(start_time, classes(name))')
        .eq('user_id', user!.id)
        .eq('status', 'confirmed')
        .gte('class_schedules.start_time', nowIso)
        .order('start_time', { referencedTable: 'class_schedules', ascending: true })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  const upcomingCount = upcomingBookings?.length ?? 0;
  const nextClass = upcomingBookings?.[0]?.class_schedules as
    | { start_time?: string; classes?: { name?: string } | null }
    | undefined;
  const nextClassLabel = nextClass?.start_time
    ? `${nextClass.classes?.name || 'Class'} · ${new Date(nextClass.start_time).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}`
    : 'No upcoming classes booked';

  return (
    <>
      <SEO 
        title="Member Dashboard" 
        description="View your upcoming classes, membership status, and class credits."
        canonical="https://www.drake.fitness/member/dashboard"
      />
      
      <MemberLayout>
        <div className="space-y-8">
          {/* Welcome Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="font-hero text-3xl md:text-4xl uppercase">
                Welcome{profile?.first_name ? `, ${profile.first_name}` : ''}!
              </h1>
              <p className="text-muted-foreground mt-1">
                Ready to move better today?
              </p>
            </div>
            <Button variant="outline" onClick={signOut} className="w-fit">
              <LogOut className="mr-2 h-4 w-4" />
              Sign Out
            </Button>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="shadow-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Membership Status
                </CardTitle>
                <CreditCard className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold text-primary">{billing?.membership?.membership_plans?.name || 'No Payment Plan'}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  <Link to="/member/billing" className="underline">Manage membership & billing</Link>
                </p>
              </CardContent>
            </Card>

            <Card className="shadow-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Class Credits
                </CardTitle>
                <Clock className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{billing?.membership?.membership_plans?.unlimited_classes ? 'Unlimited' : billing?.balance ?? '—'}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Available credits
                </p>
              </CardContent>
            </Card>

            <Card className="shadow-card">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Upcoming Classes
                </CardTitle>
                <Calendar className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{upcomingCount}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  <Link to="/member/bookings" className="underline">{nextClassLabel}</Link>
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Quick Actions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="font-hero text-xl uppercase flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-primary" />
                  Book a Class
                </CardTitle>
                <CardDescription>
                  Reserve your spot with your class credits
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild className="w-full">
                  <Link to="/member/bookings">Browse &amp; Book Classes</Link>
                </Button>
              </CardContent>
            </Card>

            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="font-hero text-xl uppercase flex items-center gap-2">
                  <User className="h-5 w-5 text-primary" />
                  Your Profile
                </CardTitle>
                <CardDescription>
                  Update your contact info and preferences
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button asChild variant="outline" className="w-full">
                  <Link to="/member/profile">Edit Profile</Link>
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Getting Started */}
          <Card className="bg-primary text-primary-foreground shadow-card">
            <CardHeader>
              <CardTitle className="font-hero text-xl uppercase">
                Getting Started
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p>
                Welcome to Drake Fitness! Sign your waiver and choose your membership to get started.
              </p>
              <ul className="list-disc list-inside space-y-2 text-primary-foreground/90">
                <li>Complete your profile with emergency contact info</li>
                <li>Browse the class schedule to see what's available</li>
                <li>Check out our class descriptions and coaches</li>
              </ul>
              <div className="pt-4 flex flex-col sm:flex-row gap-3">
                <Button asChild variant="secondary">
                  <Link to="/member/billing">Choose Membership</Link>
                </Button>
                <Button asChild variant="outline" className="bg-transparent border-primary-foreground text-primary-foreground hover:bg-primary-foreground/10">
                  <Link to="/member/bookings">Book a Class</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </MemberLayout>
    </>
  );
}
