import { useState, useEffect } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useSocket } from "@/contexts/SocketContext";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Clock, Zap, TrendingUp } from "lucide-react";
import { useLocation } from "wouter";

export default function GamePage() {
  const { user, isAuthenticated } = useAuth();
  const [, setLocation] = useLocation();
  const { gameState, isConnected, bettingEnded, gameFinalized } = useSocket();
  const [selectedColor, setSelectedColor] = useState<
    "red" | "green" | "violet" | null
  >(null);
  const [betAmount, setBetAmount] = useState("");
  const [timeLeft, setTimeLeft] = useState(0);
  const [isPlacingBet, setIsPlacingBet] = useState(false);

  const walletQuery = trpc.wallet.getWallet.useQuery(undefined, {
    enabled: isAuthenticated,
  });
  const placeBetMutation = trpc.game.placeBet.useMutation();
  const gameHistoryQuery = trpc.game.getGameHistory.useQuery({ limit: 10 });

  useEffect(() => {
    if (!gameState) return;

    const interval = setInterval(() => {
      const now = new Date().getTime();
      const endTime = new Date(gameState.bettingEndTime).getTime();
      const remaining = Math.max(0, Math.floor((endTime - now) / 1000));
      setTimeLeft(remaining);

      if (remaining === 0) {
        clearInterval(interval);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [gameState]);
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
        <Card className="bg-slate-800 border-purple-500/30 p-8 text-center max-w-md">
          <h2 className="text-2xl font-bold text-white mb-4">
            Sign In Required
          </h2>
          <p className="text-gray-400 mb-6">
            Please sign in to play the color trading game.
          </p>
          <Button
            onClick={() => setLocation("/")}
            className="bg-purple-600 hover:bg-purple-700"
          >
            Back to Home
          </Button>
        </Card>
      </div>
    );
  }

  const handlePlaceBet = async () => {
    if (!selectedColor || !betAmount) {
      toast.error("Please select a color and enter a bet amount");
      return;
    }

    if (gameState?.status !== "betting") {
      toast.error("Betting is not active");
      return;
    }

    setIsPlacingBet(true);
    try {
      await placeBetMutation.mutateAsync({
        selectedColor,
        betAmount,
      });

      toast.success(`Bet placed on ${selectedColor}!`);
      setBetAmount("");
      setSelectedColor(null);
      walletQuery.refetch();
    } catch (error: any) {
      toast.error(error.message || "Failed to place bet");
    } finally {
      setIsPlacingBet(false);
    }
  };

  const colors = [
    {
      name: "red",
      label: "Red",
      bg: "bg-red-500/20",
      border: "border-red-500",
      hover: "hover:bg-red-500/30",
    },
    {
      name: "green",
      label: "Green",
      bg: "bg-green-500/20",
      border: "border-green-500",
      hover: "hover:bg-green-500/30",
    },
    {
      name: "violet",
      label: "Violet",
      bg: "bg-violet-500/20",
      border: "border-violet-500",
      hover: "hover:bg-violet-500/30",
    },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4 sm:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold text-white">
              Color Trading
            </h1>
            <p className="text-gray-400 mt-2">
              Round #{gameState?.gameId || "Loading..."}
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm text-gray-400">Balance</p>
            <p className="text-2xl font-bold text-purple-400">
              ${walletQuery.data?.balance || "0.00"}
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          {/* Main Game Area */}
          <div className="lg:col-span-2 space-y-6">
            {/* Game Status */}
            <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-purple-500/30 p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-white">Game Status</h2>
                <div
                  className={`px-3 py-1 rounded-full text-sm font-semibold ${gameState?.status === "betting" ? "bg-green-500/20 text-green-400" : "bg-yellow-500/20 text-yellow-400"}`}
                >
                  {gameState?.status === "betting"
                    ? "🟢 Betting Active"
                    : gameState?.status === "finalized"
                      ? "✓ Finalized"
                      : "⏳ Waiting"}
                </div>
              </div>

              {gameState?.status === "betting" && (
                <div className="flex items-center gap-2 text-lg font-semibold text-purple-400">
                  <Clock className="w-5 h-5" />
                  Time Left: {timeLeft}s
                </div>
              )}

              {gameFinalized && gameState?.winningColor && (
                <div className="mt-4 p-4 bg-green-500/10 border border-green-500/30 rounded-lg">
                  <p className="text-green-400 font-semibold">
                    Winning Color: {gameState.winningColor.toUpperCase()}
                  </p>
                  <p className="text-green-300 text-sm mt-1">
                    Payout Multiplier: {gameState.payoutMultiplier}x
                  </p>
                </div>
              )}
            </Card>

            {/* Color Selection */}
            <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-purple-500/30 p-6">
              <h3 className="text-lg font-bold text-white mb-4">
                Select Color
              </h3>
              <div className="grid grid-cols-3 gap-4">
                {colors.map(color => (
                  <button
                    key={color.name}
                    onClick={() => setSelectedColor(color.name as any)}
                    disabled={gameState?.status !== "betting"}
                    className={`p-6 rounded-lg border-2 transition-all ${selectedColor === color.name ? `${color.border} ${color.bg} border-2` : `border-slate-600 ${color.bg}`} ${gameState?.status === "betting" ? color.hover : "opacity-50 cursor-not-allowed"}`}
                  >
                    <div
                      className={`w-full h-16 rounded-lg mb-2 ${color.bg}`}
                    ></div>
                    <p className="font-semibold text-white">{color.label}</p>
                  </button>
                ))}
              </div>
            </Card>

            {/* Betting Interface */}
            <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-purple-500/30 p-6">
              <h3 className="text-lg font-bold text-white mb-4">Place Bet</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-400 mb-2">
                    Bet Amount
                  </label>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      placeholder="Enter amount"
                      value={betAmount}
                      onChange={e => setBetAmount(e.target.value)}
                      disabled={gameState?.status !== "betting"}
                      className="bg-slate-700 border-slate-600 text-white placeholder-gray-500"
                    />
                    <Button
                      onClick={handlePlaceBet}
                      disabled={
                        isPlacingBet ||
                        gameState?.status !== "betting" ||
                        !selectedColor ||
                        !betAmount
                      }
                      className="bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:opacity-50"
                    >
                      {isPlacingBet ? "Placing..." : "Bet"}
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-gray-500">
                  Min: $1 | Max: $10,000 | House Edge: 5%
                </p>
              </div>
            </Card>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Connection Status */}
            <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-purple-500/30 p-4">
              <div className="flex items-center gap-2 mb-2">
                <div
                  className={`w-2 h-2 rounded-full ${isConnected ? "bg-green-500" : "bg-red-500"}`}
                ></div>
                <p className="text-sm text-gray-400">
                  {isConnected ? "Connected" : "Disconnected"}
                </p>
              </div>
              <p className="text-xs text-gray-500">Real-time synchronization</p>
            </Card>

            {/* Game History */}
            <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-purple-500/30 p-4">
              <h4 className="font-bold text-white mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                Recent Results
              </h4>
              <div className="space-y-2">
                {gameHistoryQuery.data?.slice(0, 5).map((game, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-2 bg-slate-700/50 rounded text-sm"
                  >
                    <span className="text-gray-400">#{game.id}</span>
                    <span
                      className={`font-semibold ${game.winningColor === "red" ? "text-red-400" : game.winningColor === "green" ? "text-green-400" : "text-violet-400"}`}
                    >
                      {game.winningColor?.toUpperCase()}
                    </span>
                    <span className="text-purple-400">
                      {game.payoutMultiplier}x
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            {/* Quick Stats */}
            <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-purple-500/30 p-4">
              <h4 className="font-bold text-white mb-3">Your Stats</h4>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-400">Total Bets</span>
                  <span className="text-white font-semibold">0</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Win Rate</span>
                  <span className="text-white font-semibold">0%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">Total Winnings</span>
                  <span className="text-green-400 font-semibold">$0.00</span>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
