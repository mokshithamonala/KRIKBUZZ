import { createFileRoute } from "@tanstack/react-router";
import { Award, Gift, Plus, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { DemoBadge } from "@/components/site/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useKrikbuzz } from "@/context/KrikbuzzContext";
import { achievementBadges, ASSETS, FAN_LEVELS } from "@/data/platform-data";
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
      {/* XP Rules & Achievement Thresholds */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="ott-panel rounded-2xl p-6 space-y-3">
          <h3 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-[#18231F]">
            <Sparkles className="size-5 text-[#087F5B]" /> Fan XP &amp; Scoring Rules
          </h3>
          <div className="divide-y divide-[#E1E7E3] text-sm">
            <div className="flex justify-between py-2">
              <span className="text-[#68756F]">Exact Over Bucket Prediction</span>
              <span className="font-mono font-bold text-[#087F5B]">+10 XP</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#68756F]">Adjacent Over Bucket Prediction</span>
              <span className="font-mono font-bold text-[#087F5B]">+3 XP</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#68756F]">Correct Quiz Question</span>
              <span className="font-mono font-bold text-[#087F5B]">+20 XP</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#68756F]">Level Tiers</span>
              <span className="font-semibold text-[#18231F]">
                {FAN_LEVELS.map((l) => l.name).join(" → ")}
              </span>
            </div>
          </div>
        </div>

        <div className="ott-panel rounded-2xl p-6 space-y-3">
          <h3 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-[#18231F]">
            <Award className="size-5 text-[#B58918]" /> Achievement Definitions (
            {achievementBadges.length})
          </h3>
          <div className="divide-y divide-[#E1E7E3] text-xs">
            {achievementBadges.map((b) => (
              <div key={b.id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-bold text-[#18231F]">{b.name}</p>
                  <p className="text-[#68756F]">{b.description}</p>
                </div>
                <span className="font-mono font-semibold text-[#087F5B]">Target: {b.target}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Add Reward Form */}
      <div className="ott-panel space-y-4 rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-display text-2xl font-bold uppercase text-[#18231F]">
            <Plus className="size-5 text-[#B58918]" /> Add Virtual Goodie / Reward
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
              className="border-[#D3DCD6]"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rw-cat">Category</Label>
            <select
              id="rw-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as RewardCategory)}
              className="flex h-10 w-full rounded-md border border-[#D3DCD6] bg-white px-3 text-sm"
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
              className="flex h-10 w-full rounded-md border border-[#D3DCD6] bg-white px-3 text-sm"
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
              className="border-[#D3DCD6]"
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
              className="border-[#D3DCD6]"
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
              className="border-[#D3DCD6]"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <Button onClick={handleAdd} className="bg-[#087F5B] text-white hover:bg-[#06684A]">
            <Gift className="size-4" />
            Add to Catalog
          </Button>
        </div>
      </div>

      {/* Rewards Catalog Table */}
      <div className="ott-panel overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E1E7E3] bg-[#F4F7F5] text-[0.65rem] uppercase tracking-widest text-[#68756F]">
              <tr>
                <th className="px-4 py-3">Reward</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Rarity</th>
                <th className="px-4 py-3">Cost</th>
                <th className="px-4 py-3">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E1E7E3]">
              {rewards.map((item) => (
                <tr key={item.id} className="hover:bg-[#F4F7F5]/60">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <img src={item.image} alt="" className="size-10 rounded-lg object-cover" />
                      <div>
                        <p className="font-semibold text-[#18231F]">{item.name}</p>
                        <p className="text-xs text-[#68756F]">{item.description}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 capitalize">{item.category}</td>
                  <td className="px-4 py-3 text-xs font-semibold uppercase text-[#B58918]">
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
