import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { toast } from "sonner";
import { BarChart3, DollarSign, Users, Zap } from "lucide-react";
import { useLocation } from "wouter";

export default function AdminDashboard() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [isEditing, setIsEditing] = useState(false);

  const statsQuery = trpc.admin.getPlatformStats.useQuery();
  const configQuery = trpc.admin.getGameConfig.useQuery();
  const updateConfigMutation = trpc.admin.updateGameConfig.useMutation();

  const [formData, setFormData] = useState({
    minBetAmount: configQuery.data?.minBetAmount?.toString() || "1",
    maxBetAmount: configQuery.data?.maxBetAmount?.toString() || "10000",
    bettingDurationSeconds: configQuery.data?.bettingDurationSeconds || 30,
    houseEdgePercentage: configQuery.data?.houseEdgePercentage?.toString() || "5",
    basePayoutMultiplier: configQuery.data?.basePayoutMultiplier?.toString() || "2.7",
  });

  if (user?.role !== "admin") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
        <Card className="bg-slate-800 border-purple-500/30 p-8 text-center max-w-md">
          <h2 className="text-2xl font-bold text-white mb-4">Access Denied</h2>
          <p className="text-gray-400 mb-6">You do not have permission to access this page.</p>
          <Button onClick={() => setLocation("/")} className="bg-purple-600 hover:bg-purple-700">
            Back to Home
          </Button>
        </Card>
      </div>
    );
  }

  const handleUpdateConfig = async () => {
    try {
      await updateConfigMutation.mutateAsync({
        minBetAmount: formData.minBetAmount,
        maxBetAmount: formData.maxBetAmount,
        bettingDurationSeconds: formData.bettingDurationSeconds,
        houseEdgePercentage: formData.houseEdgePercentage,
        basePayoutMultiplier: formData.basePayoutMultiplier,
      });
      toast.success("Configuration updated successfully");
      setIsEditing(false);
      configQuery.refetch();
    } catch (error: any) {
      toast.error(error.message || "Failed to update configuration");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl sm:text-4xl font-bold text-white">Admin Dashboard</h1>
          <p className="text-gray-400 mt-2">Platform monitoring and configuration</p>
        </div>

        {/* Stats Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {[
            {
              icon: Users,
              label: "Total Players",
              value: statsQuery.data?.totalUsers || "0",
              color: "from-blue-500 to-blue-600",
            },
            {
              icon: Zap,
              label: "Total Bets",
              value: statsQuery.data?.totalBets || "0",
              color: "from-purple-500 to-purple-600",
            },
            {
              icon: DollarSign,
              label: "House Edge Revenue",
              value: `$${statsQuery.data?.totalHouseEdge || "0.00"}`,
              color: "from-green-500 to-green-600",
            },
            {
              icon: BarChart3,
              label: "Completed Rounds",
              value: statsQuery.data?.totalGameRounds || "0",
              color: "from-pink-500 to-pink-600",
            },
          ].map((stat, idx) => {
            const Icon = stat.icon;
            return (
              <Card key={idx} className="bg-gradient-to-br from-slate-800 to-slate-900 border-purple-500/30 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-400 mb-1">{stat.label}</p>
                    <p className="text-2xl font-bold text-white">{stat.value}</p>
                  </div>
                  <div className={`bg-gradient-to-br ${stat.color} p-3 rounded-lg`}>
                    <Icon className="w-6 h-6 text-white" />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Configuration */}
        <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-purple-500/30 p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold text-white">Game Configuration</h2>
            <Button
              onClick={() => setIsEditing(!isEditing)}
              variant={isEditing ? "destructive" : "default"}
              className={isEditing ? "bg-red-600 hover:bg-red-700" : "bg-purple-600 hover:bg-purple-700"}
            >
              {isEditing ? "Cancel" : "Edit"}
            </Button>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[
              { label: "Min Bet Amount", key: "minBetAmount", type: "text" },
              { label: "Max Bet Amount", key: "maxBetAmount", type: "text" },
              { label: "Betting Duration (seconds)", key: "bettingDurationSeconds", type: "number" },
              { label: "House Edge (%)", key: "houseEdgePercentage", type: "text" },
              { label: "Base Payout Multiplier", key: "basePayoutMultiplier", type: "text" },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-sm font-medium text-gray-400 mb-2">{field.label}</label>
                {isEditing ? (
                  <Input
                    type={field.type}
                    value={formData[field.key as keyof typeof formData]}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        [field.key]: field.type === "number" ? parseInt(e.target.value) : e.target.value,
                      })
                    }
                    className="bg-slate-700 border-slate-600 text-white"
                  />
                ) : (
                  <p className="text-lg font-semibold text-white">{formData[field.key as keyof typeof formData]}</p>
                )}
              </div>
            ))}
          </div>

          {isEditing && (
            <div className="mt-6 flex gap-3">
              <Button
                onClick={handleUpdateConfig}
                disabled={updateConfigMutation.isPending}
                className="bg-green-600 hover:bg-green-700"
              >
                {updateConfigMutation.isPending ? "Saving..." : "Save Changes"}
              </Button>
              <Button onClick={() => setIsEditing(false)} variant="outline" className="border-purple-500 text-purple-400">
                Cancel
              </Button>
            </div>
          )}
        </Card>

        {/* Info Section */}
        <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-purple-500/30 p-6 mt-8">
          <h3 className="text-lg font-bold text-white mb-4">Platform Information</h3>
          <div className="grid md:grid-cols-2 gap-6 text-sm">
            <div>
              <p className="text-gray-400 mb-1">House Edge Mechanism</p>
              <p className="text-white">The platform retains a percentage of winnings as house edge to ensure profitability. This is calculated on each round based on the betting distribution.</p>
            </div>
            <div>
              <p className="text-gray-400 mb-1">Payout Calculation</p>
              <p className="text-white">Payouts are dynamically calculated based on the total bets and bets on the winning color, then reduced by the house edge percentage.</p>
            </div>
            <div>
              <p className="text-gray-400 mb-1">Real-Time Synchronization</p>
              <p className="text-white">All game events are synchronized in real-time using Socket.io, ensuring seamless gameplay across all connected clients.</p>
            </div>
            <div>
              <p className="text-gray-400 mb-1">Security</p>
              <p className="text-white">All transactions are encrypted and verified on the server. User balances are protected with secure session management.</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
