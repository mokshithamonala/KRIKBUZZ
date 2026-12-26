import { createFileRoute } from "@tanstack/react-router";
import { Gift, Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { ASSETS } from "@/data/platform-data";
import type { RewardCategory, RewardItem } from "@/types/cricket";

export const Route = createFileRoute("/admin/rewards")({
  component: AdminRewardsPage,
});

function AdminRewardsPage() {
  const { rewards, addRewardItem } = useKrikbuzz();

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<RewardCategory>("merchandise");
  const [pointsCost, setPointsCost] = useState(500);
  const [stock, setStock] = useState(10);
  const [rarity, setRarity] = useState<RewardItem["rarity"]>("rare");

  const handleAdd = () => {
    if (!name.trim()) {
      toast.error("Reward name is required.");
      return;
    }
    const item: RewardItem = {
      id: `rw-${Date.now()}`,
      name: name.trim(),
      description: description.trim() || "Demo reward added from Admin Inventory.",
      category,
      pointsCost: Math.max(10, pointsCost),
      stock: Math.max(1, stock),
      image: ASSETS.stadiumGround,
      rarity,
    };
    addRewardItem(item);
    setName("");
    setDescription("");
    toast.success(`Added reward: ${item.name}`);
  };

  return (
    <div className="space-y-6">
      <div className="glass space-y-4 rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase">
            <Plus className="size-5 text-gold" /> Add Reward Item
          </h2>
          <DemoBadge label="Virtual demo catalog" />
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="rw-name">Item Name</Label>
            <Input
              id="rw-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Champions Scarf"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rw-cat">Category</Label>
            <select
              id="rw-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as RewardCategory)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="merchandise">Merchandise</option>
              <option value="badges">Badges</option>
              <option value="prediction">Prediction</option>
              <option value="quiz">Quiz</option>
              <option value="loyalty">Loyalty</option>
              <option value="special">Special</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rw-rar">Rarity</Label>
            <select
              id="rw-rar"
              value={rarity}
              onChange={(e) => setRarity(e.target.value as RewardItem["rarity"])}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="common">Common</option>
              <option value="rare">Rare</option>
              <option value="epic">Epic</option>
              <option value="legendary">Legendary</option>
            </select>
          </div>
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
            <Label htmlFor="rw-desc">Description</Label>
            <Input
              id="rw-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short item details"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rw-cost">Points Cost</Label>
            <Input
              id="rw-cost"
              type="number"
              min={10}
              value={pointsCost}
              onChange={(e) => setPointsCost(Number(e.target.value) || 100)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rw-stock">Stock Qty</Label>
            <Input
              id="rw-stock"
              type="number"
              min={1}
              value={stock}
              onChange={(e) => setStock(Number(e.target.value) || 1)}
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={handleAdd}>
            <Gift className="size-4" />
            Add to Catalog
          </Button>
        </div>
      </div>

      <div className="glass overflow-hidden rounded-3xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border/70 bg-background/50 text-[0.65rem] uppercase tracking-widest text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Reward</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Rarity</th>
                <th className="px-4 py-3">Cost</th>
                <th className="px-4 py-3">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {rewards.map((item) => (
                <tr key={item.id} className="hover:bg-secondary/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img src={item.image} alt="" className="size-10 rounded-lg object-cover" />
                      <div>
                        <p className="font-semibold">{item.name}</p>
                        <p className="text-xs text-muted-foreground">{item.description}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 capitalize">{item.category}</td>
                  <td className="px-4 py-3 uppercase text-xs font-semibold text-gold">
                    {item.rarity}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums">{item.pointsCost} pts</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{item.stock}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
