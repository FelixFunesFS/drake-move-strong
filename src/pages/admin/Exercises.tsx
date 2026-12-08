import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { WithTip } from "@/components/ui/info-tip";
import { toast } from "sonner";
import { Plus, Search, Edit, Trash2, Video, Dumbbell, X, SlidersHorizontal } from "lucide-react";
import type { Database } from "@/integrations/supabase/types";
import { FAMILY_LABELS, FAMILY_ORDER, type MovementFamily } from "@/lib/workoutProgram";

type Exercise = Database["public"]["Tables"]["exercises"]["Row"];
type DifficultyLevel = Database["public"]["Enums"]["difficulty_level"];

const EQUIPMENT = [
  "Kettlebell", "Barbell", "Dumbbell", "Bodyweight", "Bands", "Mace", "Sandbag", "Cable", "TRX"
];

const DIFFICULTY_LEVELS: { value: DifficultyLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
  { value: "all_levels", label: "All Levels" },
];

interface ExerciseFormData {
  name: string;
  description: string;
  instructions: string;
  family: MovementFamily;
  regression: string;
  progression: string;
  is_unilateral: boolean;
  contraindications: string;
  equipment: string[];
  difficulty_level: DifficultyLevel;
  video_id: string | null;
  cues: string[];
  is_active: boolean;
}

const defaultFormData: ExerciseFormData = {
  name: "",
  description: "",
  instructions: "",
  family: "other",
  regression: "",
  progression: "",
  is_unilateral: false,
  contraindications: "",
  equipment: [],
  difficulty_level: "all_levels",
  video_id: null,
  cues: [],
  is_active: true,
};

export default function Exercises() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(12);
  const [familyFilter, setFamilyFilter] = useState<string>("all");
  const [equipmentFilter, setEquipmentFilter] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingExercise, setEditingExercise] = useState<Exercise | null>(null);
  const [formData, setFormData] = useState<ExerciseFormData>(defaultFormData);
  const [newCue, setNewCue] = useState("");

  // Fetch exercises
  const { data: exercises, isLoading } = useQuery({
    queryKey: ["admin-exercises"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("exercises")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

      if (error) throw error;
      return data as Exercise[];
    },
  });

  // Fetch videos for linking
  const { data: videos } = useQuery({
    queryKey: ["exercise-videos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("videos")
        .select("id, title, thumbnail_url")
        .eq("is_active", true)
        .order("title");

      if (error) throw error;
      return data;
    },
  });

  // Create/Update mutation
  const saveMutation = useMutation({
    mutationFn: async (data: ExerciseFormData) => {
      const payload = {
        name: data.name.trim(),
        family: data.family,
        description: data.description,
        instructions: data.instructions,
        equipment: data.equipment,
        difficulty_level: data.difficulty_level,
        video_id: data.video_id || null,
        cues: data.cues,
        regression: data.regression.trim() || null,
        progression: data.progression.trim() || null,
        is_unilateral: data.is_unilateral,
        contraindications: data.contraindications.trim() || null,
        is_active: data.is_active,
      };
      const { error } = editingExercise
        ? await supabase.from("exercises").update(payload).eq("id", editingExercise.id)
        : await supabase.from("exercises").insert(payload);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-exercises"] });
      // The workout builder's movement picker reads the same library.
      queryClient.invalidateQueries({ queryKey: ["movements"] });
      toast.success(editingExercise ? "Movement updated" : "Movement added");
      handleCloseDialog();
    },
    onError: (error) => {
      toast.error(error.message.includes("exercises_name_key") ? "A movement with this name already exists." : "Failed to save movement: " + error.message);
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("exercises").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-exercises"] });
      toast.success("Movement deleted");
    },
    onError: (error) => {
      toast.error("Failed to delete movement: " + error.message);
    },
  });

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingExercise(null);
    setFormData(defaultFormData);
    setNewCue("");
  };

  const handleEditExercise = (exercise: Exercise) => {
    setEditingExercise(exercise);
    setFormData({
      name: exercise.name,
      description: exercise.description || "",
      instructions: exercise.instructions || "",
      family: (exercise.family as MovementFamily) || "other",
      regression: exercise.regression || "",
      progression: exercise.progression || "",
      is_unilateral: exercise.is_unilateral ?? false,
      contraindications: exercise.contraindications || "",
      equipment: exercise.equipment || [],
      difficulty_level: exercise.difficulty_level || "all_levels",
      video_id: exercise.video_id,
      cues: exercise.cues || [],
      is_active: exercise.is_active ?? true,
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saveMutation.isPending) return;
    if (!formData.name.trim()) {
      toast.error("Movement name is required");
      return;
    }
    saveMutation.mutate(formData);
  };

  const toggleArrayItem = (array: string[], item: string): string[] => {
    return array.includes(item)
      ? array.filter((i) => i !== item)
      : [...array, item];
  };

  const addCue = () => {
    if (newCue.trim()) {
      setFormData({ ...formData, cues: [...formData.cues, newCue.trim()] });
      setNewCue("");
    }
  };

  const removeCue = (index: number) => {
    setFormData({
      ...formData,
      cues: formData.cues.filter((_, i) => i !== index),
    });
  };

  // Filter exercises
  const filteredExercises = exercises?.filter((exercise) => {
    const matchesSearch =
      exercise.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      exercise.description?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesMuscle = familyFilter === "all" || exercise.family === familyFilter;

    const matchesEquipment =
      equipmentFilter === "all" ||
      exercise.equipment?.includes(equipmentFilter);

    return matchesSearch && matchesMuscle && matchesEquipment;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Movement Library</h1>
          <p className="text-muted-foreground">
            The movements coaches pick from when they build a workout. Cues and options stay editable per workout.
          </p>
        </div>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="shrink-0" onClick={() => setFormData(defaultFormData)}>
              <Plus className="h-4 w-4 mr-2" />
              Add movement
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {editingExercise ? "Edit movement" : "Add a movement"}
              </DialogTitle>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Basic Info */}
              <div className="space-y-4">
                <div>
                  <Label htmlFor="name">Movement name *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) =>
                      setFormData({ ...formData, name: e.target.value })
                    }
                    placeholder="e.g., Kettlebell Swing"
                  />
                </div>

                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) =>
                      setFormData({ ...formData, description: e.target.value })
                    }
                    placeholder="Brief description of the exercise..."
                    rows={2}
                  />
                </div>

                <div>
                  <Label htmlFor="instructions">Instructions (Markdown)</Label>
                  <Textarea
                    id="instructions"
                    value={formData.instructions}
                    onChange={(e) =>
                      setFormData({ ...formData, instructions: e.target.value })
                    }
                    placeholder="Step-by-step instructions..."
                    rows={4}
                  />
                </div>
              </div>

              {/* Family */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="family">Movement family</Label>
                  <Select value={formData.family} onValueChange={(value: MovementFamily) => setFormData({ ...formData, family: value })}>
                    <SelectTrigger id="family"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FAMILY_ORDER.map((family) => (
                        <SelectItem key={family} value={family}>{FAMILY_LABELS[family]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-end gap-2 pb-2">
                  <Switch id="unilateral" checked={formData.is_unilateral}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_unilateral: checked })} />
                  <Label htmlFor="unilateral">One side at a time</Label>
                </div>
              </div>

              {/* Equipment */}
              <div>
                <Label>Equipment</Label>
                <div className="flex flex-wrap gap-2 mt-2">
                  {EQUIPMENT.map((equip) => (
                    <Badge
                      key={equip}
                      variant={
                        formData.equipment.includes(equip)
                          ? "default"
                          : "outline"
                      }
                      className="cursor-pointer"
                      onClick={() =>
                        setFormData({
                          ...formData,
                          equipment: toggleArrayItem(
                            formData.equipment,
                            equip
                          ),
                        })
                      }
                    >
                      {equip}
                    </Badge>
                  ))}
                </div>
              </div>

              {/* Difficulty & Video */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Difficulty Level</Label>
                  <Select
                    value={formData.difficulty_level}
                    onValueChange={(value: DifficultyLevel) =>
                      setFormData({ ...formData, difficulty_level: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DIFFICULTY_LEVELS.map((level) => (
                        <SelectItem key={level.value} value={level.value}>
                          {level.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label>Demo Video</Label>
                  <Select
                    value={formData.video_id || "none"}
                    onValueChange={(value) =>
                      setFormData({
                        ...formData,
                        video_id: value === "none" ? null : value,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select video" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No video</SelectItem>
                      {videos?.map((video) => (
                        <SelectItem key={video.id} value={video.id}>
                          {video.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Coaching Cues */}
              <div>
                <Label>Coaching Cues</Label>
                <div className="flex gap-2 mt-2">
                  <Input
                    value={newCue}
                    onChange={(e) => setNewCue(e.target.value)}
                    placeholder="e.g., Keep your back flat"
                    onKeyPress={(e) => e.key === "Enter" && (e.preventDefault(), addCue())}
                  />
                  <Button type="button" onClick={addCue} variant="outline">
                    Add
                  </Button>
                </div>
                {formData.cues.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-3">
                    {formData.cues.map((cue, index) => (
                      <Badge key={index} variant="secondary" className="gap-1">
                        {cue}
                        <X
                          className="h-3 w-3 cursor-pointer"
                          onClick={() => removeCue(index)}
                        />
                      </Badge>
                    ))}
                  </div>
                )}
              </div>

              {/* Options and safety */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <Label htmlFor="regression">Easier option</Label>
                  <Input id="regression" value={formData.regression} maxLength={120} placeholder="e.g., Half-kneeling press"
                    onChange={(e) => setFormData({ ...formData, regression: e.target.value })} />
                </div>
                <div>
                  <Label htmlFor="progression">Harder option</Label>
                  <Input id="progression" value={formData.progression} maxLength={120} placeholder="e.g., Ladders, then a heavier bell"
                    onChange={(e) => setFormData({ ...formData, progression: e.target.value })} />
                </div>
              </div>
              <div>
                <Label htmlFor="contraindications">Safety notes</Label>
                <Input id="contraindications" value={formData.contraindications} maxLength={200} placeholder="e.g., Needs pain-free overhead range"
                  onChange={(e) => setFormData({ ...formData, contraindications: e.target.value })} />
                <p className="mt-1 text-xs text-muted-foreground">Shown to coaches when they pick the movement. Never shown on the studio screen.</p>
              </div>

              {/* Active Status */}
              <div className="flex items-center gap-2">
                <Switch
                  checked={formData.is_active}
                  onCheckedChange={(checked) =>
                    setFormData({ ...formData, is_active: checked })
                  }
                />
                <Label>Published (coaches can pick it)</Label>
              </div>

              {/* Submit */}
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCloseDialog}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={saveMutation.isPending} loadingText="Saving…">
                  Save movement
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex min-w-0 items-center gap-2">
        <div className="relative min-w-0 flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search movements" placeholder="Search movements" value={searchQuery} onChange={event => { setSearchQuery(event.target.value); setVisibleCount(12); }} className="h-12 pl-10" /></div>
        <Popover><WithTip tip="Filter movements by family or equipment"><PopoverTrigger asChild><Button variant={familyFilter !== 'all' || equipmentFilter !== 'all' ? 'secondary' : 'outline'} size="icon" aria-label="Movement filters" className="h-12 w-12 shrink-0"><SlidersHorizontal className="h-5 w-5" /></Button></PopoverTrigger></WithTip><PopoverContent align="end" className="max-w-[calc(100vw-2rem)] space-y-3"><p className="font-heading font-semibold">Movement filters</p>            <Select value={familyFilter} onValueChange={value => { setFamilyFilter(value); setVisibleCount(12); }}>
              <SelectTrigger className="w-full" aria-label="Filter by movement family">
                <SelectValue placeholder="Movement family" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All families</SelectItem>
                {FAMILY_ORDER.map((family) => (
                  <SelectItem key={family} value={family}>
                    {FAMILY_LABELS[family]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={equipmentFilter} onValueChange={value => { setEquipmentFilter(value); setVisibleCount(12); }}>
              <SelectTrigger className="w-full" aria-label="Filter by equipment">
                <SelectValue placeholder="Equipment" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Equipment</SelectItem>
                {EQUIPMENT.map((equip) => (
                  <SelectItem key={equip} value={equip}>
                    {equip}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>{(familyFilter !== 'all' || equipmentFilter !== 'all') && <Button variant="ghost" className="w-full" onClick={() => { setFamilyFilter('all'); setEquipmentFilter('all'); setVisibleCount(12); }}><X className="h-4 w-4" />Clear filters</Button>}</PopoverContent></Popover>
      </div>

      {/* Exercise List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Dumbbell className="h-5 w-5" />
            Movements ({filteredExercises?.length || 0})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8 text-muted-foreground">
              Loading movements...
            </div>
          ) : filteredExercises?.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              No movements match. Clear the search or add a movement.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Movement</TableHead>
                  <TableHead>Family</TableHead>
                  <TableHead>Equipment</TableHead>
                  <TableHead>Difficulty</TableHead>
                  <TableHead>Video</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredExercises?.slice(0, visibleCount).map((exercise) => (
                  <TableRow key={exercise.id}>
                    <TableCell>
                      <div>
                        <p className="font-medium">{exercise.name}</p>
                        {exercise.description && (
                          <p className="text-sm text-muted-foreground line-clamp-1">
                            {exercise.description}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1 text-sm">
                        {FAMILY_LABELS[exercise.family as MovementFamily] ?? exercise.family}
                        {exercise.is_unilateral && (
                          <Badge variant="outline" className="text-xs">One side</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {exercise.equipment?.slice(0, 2).map((equip) => (
                          <Badge key={equip} variant="secondary" className="text-xs">
                            {equip}
                          </Badge>
                        ))}
                        {(exercise.equipment?.length || 0) > 2 && (
                          <Badge variant="secondary" className="text-xs">
                            +{(exercise.equipment?.length ?? 0) - 2}
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {exercise.difficulty_level?.replace("_", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {exercise.video_id ? (
                        <Video className="h-4 w-4 text-primary" />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={exercise.is_active ? "default" : "secondary"}
                      >
                        {exercise.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEditExercise(exercise)}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            if (confirm("Delete this movement? Workouts that already use it keep their own copy.")) {
                              deleteMutation.mutate(exercise.id);
                            }
                          }}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {(filteredExercises?.length ?? 0) > visibleCount && <Button variant="outline" className="mt-4 w-full" onClick={() => setVisibleCount(count => count + 12)}>Show more movements</Button>}
        </CardContent>
      </Card>
    </div>
  );
}
