import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/LazyAuthContext";
import { SEO } from "@/components/SEO";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Dumbbell, Calendar, Clock, Play, CheckCircle, 
  TrendingUp, Target, Lock
} from "lucide-react";
import { format, differenceInDays, startOfWeek, endOfWeek, isWithinInterval } from "date-fns";
import { useContentAccess } from "@/hooks/useContentAccess";

interface WorkoutTemplate {
  id: string;
  name: string;
  description: string | null;
  focus_area: string | null;
  difficulty_level: string | null;
  estimated_duration_minutes: number | null;
}

interface MemberWorkoutPlan {
  id: string;
  template_id: string;
  start_date: string;
  end_date: string | null;
  status: string | null;
  frequency_per_week: number | null;
  custom_notes: string | null;
  template: WorkoutTemplate;
}

interface WorkoutLog {
  id: string;
  plan_id: string | null;
  workout_date: string;
  duration_minutes: number | null;
  rating: number | null;
  completed_at: string | null;
}

export default function MemberWorkouts() {
  const { user, profile } = useAuth();
  const [activeTab, setActiveTab] = useState("plans");
  const [historyVisible, setHistoryVisible] = useState(10);

  // Fetch member's workout plans
  const { data: workoutPlans, isLoading: plansLoading } = useQuery({
    queryKey: ["my-workout-plans", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("member_workout_plans")
        .select("*, workout_template_versions(name, description, focus_area, difficulty_level, estimated_duration_minutes)")
        .eq("user_id", user.id)
        .is("archived_at", null)
        .order("assigned_at", { ascending: false });

      if (error) throw error;

      return data.map((plan) => ({
        id: plan.id,
        template_id: plan.template_id,
        start_date: plan.start_date,
        end_date: plan.end_date,
        status: plan.status,
        frequency_per_week: plan.frequency_per_week,
        custom_notes: plan.custom_notes,
        template: { id: plan.template_id, ...(plan.workout_template_versions as object) } as WorkoutTemplate,
      })) as MemberWorkoutPlan[];
    },
    enabled: !!user,
  });

  // Fetch workout logs
  const { data: workoutLogs } = useQuery({
    queryKey: ["my-workout-logs", user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from("workout_logs")
        .select("*")
        .eq("user_id", user.id)
        .order("workout_date", { ascending: false })
        .limit(50);

      if (error) throw error;
      return data as WorkoutLog[];
    },
    enabled: !!user,
  });

  const { isVIP } = useContentAccess();
  const activePlans = workoutPlans?.filter((p) => p.status === "active") || [];

  // Calculate weekly stats
  const thisWeekStart = startOfWeek(new Date(), { weekStartsOn: 1 });
  const thisWeekEnd = endOfWeek(new Date(), { weekStartsOn: 1 });
  const thisWeekLogs = workoutLogs?.filter((log) =>
    isWithinInterval(new Date(log.workout_date), { start: thisWeekStart, end: thisWeekEnd })
  ) || [];

  const totalWorkoutsThisWeek = thisWeekLogs.length;
  const totalMinutesThisWeek = thisWeekLogs.reduce((sum, log) => sum + (log.duration_minutes || 0), 0);
  const weeklyGoal = activePlans[0]?.frequency_per_week || 3;
  const weeklyProgress = Math.min(100, (totalWorkoutsThisWeek / weeklyGoal) * 100);

  if (!isVIP && (!workoutPlans || workoutPlans.length === 0)) {
    return (
      <>
        <SEO title="My Workouts" description="View your personalized workout plans" />
        <div className="space-y-6">
          <div>
            <h1 className="font-hero text-2xl md:text-3xl uppercase">My Workouts</h1>
            <p className="text-muted-foreground">Personalized training plans</p>
          </div>

          <Card className="border-2 border-dashed">
            <CardContent className="py-12 text-center">
              <Lock className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-xl font-semibold mb-2">VIP Feature</h2>
              <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                Personalized workout plans are exclusively available for VIP Unlimited members. 
                Upgrade to get custom training programs designed by our coaches.
              </p>
              <Button asChild>
                <Link to="/pricing">Upgrade to VIP</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </>
    );
  }

  return (
    <>
      <SEO title="My Workouts" description="View your personalized workout plans" />
      <div className="space-y-6">
        <div>
          <h1 className="font-hero text-2xl md:text-3xl uppercase">My Workouts</h1>
          <p className="text-muted-foreground">
            {profile?.first_name ? `Hey ${profile.first_name}! ` : ""}
            Here are your personalized training plans
          </p>
        </div>

        <dl className="app-spotlight grid grid-cols-3 gap-2 border-y py-4 text-center">
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Weekly goal</dt><dd className="mt-1 font-hero text-2xl tabular-nums">{totalWorkoutsThisWeek}/{weeklyGoal}</dd><Progress value={weeklyProgress} aria-label="Weekly workout goal" className="mx-auto mt-2 h-1 max-w-20" /></div>
          <div className="min-w-0 border-x"><dt className="text-xs text-muted-foreground">Minutes this week</dt><dd className="mt-1 font-hero text-2xl tabular-nums">{totalMinutesThisWeek}</dd></div>
          <div className="min-w-0"><dt className="text-xs text-muted-foreground">Workouts logged</dt><dd className="mt-1 font-hero text-2xl tabular-nums">{workoutLogs?.length || 0}</dd></div>
        </dl>

        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList aria-label="Workout views" className="grid h-auto w-full grid-cols-2">
            <TabsTrigger className="min-h-11" value="plans">My Plans</TabsTrigger>
            <TabsTrigger className="min-h-11" value="history">Workout History</TabsTrigger>
          </TabsList>

          <TabsContent value="plans" className="mt-6 space-y-4">
        {/* Active Plan Quick Start */}
        {activeTab === "plans" && activePlans.length > 0 && (
          <Card className="border-primary bg-primary/5 text-foreground">
            <CardContent className="py-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <Badge className="mb-2">Active Plan</Badge>
                  <h3 className="text-xl font-semibold">{activePlans[0].template.name}</h3>
                  <p className="text-muted-foreground">
                    {activePlans[0].template.description || "Start your workout session"}
                  </p>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {activePlans[0].template.focus_area && (
                      <Badge variant="outline">{activePlans[0].template.focus_area}</Badge>
                    )}
                    {activePlans[0].template.estimated_duration_minutes && (
                      <span className="text-sm text-muted-foreground flex items-center gap-1">
                        <Clock className="h-4 w-4" />
                        ~{activePlans[0].template.estimated_duration_minutes} min
                      </span>
                    )}
                  </div>
                </div>
                <Button size="lg" asChild className="gap-2">
                  <Link to={`/member/workouts/${activePlans[0].id}/session`}>
                    <Play className="h-5 w-5" />
                    Start Workout
                  </Link>
                </Button>
              </div>
              {activePlans[0].custom_notes && (
                <div className="mt-4 p-3 bg-background rounded-lg border">
                  <p className="text-sm font-medium mb-1">Coach Notes:</p>
                  <p className="text-sm text-muted-foreground">{activePlans[0].custom_notes}</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

            {plansLoading ? (
              <div className="grid gap-4">
                {[1, 2].map((i) => (
                  <Card key={i} className="animate-pulse">
                    <CardContent className="py-6">
                      <div className="h-6 bg-muted rounded w-1/3 mb-2" />
                      <div className="h-4 bg-muted rounded w-2/3" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : workoutPlans?.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="py-12 text-center">
                  <Dumbbell className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-medium mb-2">No Plans Assigned Yet</h3>
                  <p className="text-muted-foreground">
                    Your coach will assign a personalized workout plan soon.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4">
                {workoutPlans?.filter(plan => plan.id !== activePlans[0]?.id).map((plan) => (
                  <WorkoutPlanCard key={plan.id} plan={plan} logs={workoutLogs || []} />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="history" className="mt-6">
            {!workoutLogs || workoutLogs.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="py-12 text-center">
                  <TrendingUp className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-medium mb-2">No Workout History</h3>
                  <p className="text-muted-foreground">
                    Complete your first workout to start tracking your progress.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {workoutLogs.slice(0, historyVisible).map((log) => (
                  <Card key={log.id}>
                    <CardContent className="py-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-2 rounded-lg bg-success/10">
                            <CheckCircle className="h-5 w-5 text-success" />
                          </div>
                          <div>
                            <p className="font-medium">
                              {format(new Date(log.workout_date), "EEEE, MMM d")}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {log.duration_minutes ? `${log.duration_minutes} minutes` : "Completed"}
                              {log.rating && ` • Difficulty: ${log.rating}/5`}
                            </p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {workoutLogs.length > historyVisible && <Button variant="outline" className="w-full" onClick={() => setHistoryVisible(count => count + 10)}>Show more</Button>}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}

function WorkoutPlanCard({ plan, logs }: { plan: MemberWorkoutPlan; logs: WorkoutLog[] }) {
  const planLogs = logs.filter((l) => l.plan_id === plan.id);
  const daysRemaining = plan.end_date
    ? differenceInDays(new Date(plan.end_date), new Date())
    : null;

  return (
    <Card className={plan.status === "active" ? "border-primary" : ""}>
      <CardContent className="py-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h3 className="font-semibold text-lg">{plan.template.name}</h3>
              <Badge
                variant={
                  plan.status === "active"
                    ? "default"
                    : plan.status === "completed"
                    ? "secondary"
                    : "outline"
                }
                className={plan.status === "active" ? "border-success/25 bg-success/10 text-success" : ""}
              >
                {plan.status}
              </Badge>
            </div>

            {plan.template.description && (
              <p className="text-muted-foreground text-sm mb-2">
                {plan.template.description}
              </p>
            )}

            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                Started {format(new Date(plan.start_date), "MMM d, yyyy")}
              </span>
              {plan.frequency_per_week && (
                <span className="flex items-center gap-1">
                  <Target className="h-4 w-4" />
                  {plan.frequency_per_week}× per week
                </span>
              )}
              {plan.template.estimated_duration_minutes && (
                <span className="flex items-center gap-1">
                  <Clock className="h-4 w-4" />
                  ~{plan.template.estimated_duration_minutes} min
                </span>
              )}
            </div>

            {planLogs.length > 0 && (
              <p className="text-sm text-primary mt-2">
                {planLogs.length} workout{planLogs.length !== 1 ? "s" : ""} completed
              </p>
            )}

            {daysRemaining !== null && daysRemaining > 0 && (
              <p className="text-sm text-muted-foreground mt-1">
                {daysRemaining} days remaining
              </p>
            )}
          </div>

          {plan.status === "active" && (
            <Button asChild>
              <Link to={`/member/workouts/${plan.id}/session`}>
                <Play className="h-4 w-4 mr-2" />
                Start
              </Link>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
