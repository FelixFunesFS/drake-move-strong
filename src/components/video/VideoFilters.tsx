import { Search, SlidersHorizontal, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { WithTip } from "@/components/ui/info-tip";

interface Category {
  id: string;
  name: string;
  slug: string;
}

interface VideoFiltersProps {
  categories: Category[];
  selectedCategory: string | null;
  onCategoryChange: (category: string | null) => void;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  selectedDifficulty: string | null;
  onDifficultyChange: (difficulty: string | null) => void;
  className?: string;
}

const difficulties = [
  { value: 'all_levels', label: 'All Levels' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

export default function VideoFilters({
  categories,
  selectedCategory,
  onCategoryChange,
  searchQuery,
  onSearchChange,
  selectedDifficulty,
  onDifficultyChange,
  className
}: VideoFiltersProps) {
  const hasFilters = selectedCategory || searchQuery || selectedDifficulty;

  const clearFilters = () => {
    onCategoryChange(null);
    onSearchChange('');
    onDifficultyChange(null);
  };

  const filterCount = Number(Boolean(selectedCategory)) + Number(Boolean(selectedDifficulty));
  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      <div className="relative min-w-0 flex-1">
        <Search aria-hidden className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Search videos" placeholder="Search videos" value={searchQuery} onChange={event => onSearchChange(event.target.value)} className="h-12 pl-10 pr-11" />
        {searchQuery && <Button variant="ghost" size="icon" aria-label="Clear video search" onClick={() => onSearchChange('')} className="absolute right-1 top-1 h-10 w-10"><X className="h-4 w-4" /></Button>}
      </div>
      <Popover>
        <WithTip tip="Filter by category or difficulty"><PopoverTrigger asChild><Button variant={filterCount ? 'secondary' : 'outline'} size="icon" className="relative h-12 w-12 shrink-0" aria-label={filterCount ? `Video filters, ${filterCount} active` : 'Video filters'}><SlidersHorizontal className="h-5 w-5" />{filterCount > 0 && <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">{filterCount}</span>}</Button></PopoverTrigger></WithTip>
        <PopoverContent align="end" className="max-w-[calc(100vw-2rem)] space-y-4">
          <h2 className="font-heading font-semibold">Video filters</h2>
          <div className="space-y-2"><p id="video-category-label" className="text-sm font-medium">Category</p><Select value={selectedCategory || 'all'} onValueChange={value => onCategoryChange(value === 'all' ? null : value)}><SelectTrigger aria-labelledby="video-category-label"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All categories</SelectItem>{categories.map(category => <SelectItem key={category.id} value={category.slug}>{category.name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><p id="video-difficulty-label" className="text-sm font-medium">Difficulty</p><Select value={selectedDifficulty || 'all'} onValueChange={value => onDifficultyChange(value === 'all' ? null : value)}><SelectTrigger aria-labelledby="video-difficulty-label"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Any difficulty</SelectItem>{difficulties.map(difficulty => <SelectItem key={difficulty.value} value={difficulty.value}>{difficulty.label}</SelectItem>)}</SelectContent></Select></div>
          {hasFilters && <Button variant="ghost" className="w-full" onClick={clearFilters}><X className="h-4 w-4" />Clear filters</Button>}
        </PopoverContent>
      </Popover>
    </div>
  );
}
