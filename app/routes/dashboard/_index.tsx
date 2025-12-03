import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { api } from "@/trpc/client";
import { LogoutButton } from "@/components/logout-button";

const DEFAULT_URLS = [
  "https://www.allrecipes.com/recipe/144299/nikujaga-japanese-style-meat-and-potatoes/",
  "https://www.allrecipes.com/recipe/45613/mango-teriyaki-marinade/",
  "https://www.allrecipes.com/recipe/77935/creamy-sweet-potato-with-ginger-soup/",
  "https://www.allrecipes.com/recipe/284494/spiced-purple-plum-jam/",
];

interface ScraperJob {
  id: string;
  url: string;
  instanceId: string | null;
  status: "idle" | "starting" | "running" | "complete" | "error";
  output?: unknown;
  error?: string;
}

function ScraperJobRow({ 
  job, 
  onUrlChange, 
  onRemove,
  canRemove,
}: { 
  job: ScraperJob; 
  onUrlChange: (url: string) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const statusQuery = api.workflows.getWorkflowStatus.useQuery(
    { workflowType: "scraper", instanceId: job.instanceId ?? "" },
    { enabled: !!job.instanceId, refetchInterval: 2000 }
  );

  const status = statusQuery.data?.status ?? job.status;
  const output = statusQuery.data?.output ?? job.output;
  const error = statusQuery.data?.error;

  return (
    <div className="space-y-2 p-3 border rounded-lg bg-card">
      <div className="flex gap-2">
        <Input
          type="url"
          value={job.url}
          onChange={(e) => onUrlChange(e.target.value)}
          placeholder="https://www.allrecipes.com/recipe/..."
          disabled={job.status !== "idle"}
          className="flex-1"
        />
        {canRemove && job.status === "idle" && (
          <Button variant="ghost" size="icon" onClick={onRemove} className="shrink-0">
            <span className="text-lg">×</span>
          </Button>
        )}
      </div>
      
      {job.instanceId && (
        <div className="text-xs space-y-1 pt-2 border-t">
          <div className="flex items-center gap-2">
            <span className="font-medium">Status:</span>
            <span
              className={
                status === "complete"
                  ? "text-green-600"
                  : status === "running"
                    ? "text-blue-600"
                    : status === "error"
                      ? "text-red-600"
                      : "text-yellow-600"
              }
            >
              {status}
            </span>
          </div>
          {output && (
            <div>
              <span className="font-medium">Output:</span>
              <pre className="mt-1 p-2 bg-muted rounded text-xs overflow-auto max-h-32">
                {JSON.stringify(output, null, 2)}
              </pre>
            </div>
          )}
          {error && (
            <div className="text-red-500">
              <span className="font-medium">Error:</span> {JSON.stringify(error)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function RecipesWorkflowPage() {
  const [scraperJobs, setScraperJobs] = useState<ScraperJob[]>(
    DEFAULT_URLS.map((url, i) => ({
      id: `job-${i}`,
      url,
      instanceId: null,
      status: "idle",
    }))
  );
  const [recipeId, setRecipeId] = useState("");
  const [pipelineInstanceId, setPipelineInstanceId] = useState<string | null>(
    null
  );
  const [isStartingAll, setIsStartingAll] = useState(false);

  const scrapeRecipeMutation = api.workflows.scrapeRecipe.useMutation();

  const runPipelineMutation = api.workflows.runPipeline.useMutation({
    onSuccess: (data) => {
      setPipelineInstanceId(data.instanceId);
    },
  });

  const pipelineStatusQuery = api.workflows.getWorkflowStatus.useQuery(
    { workflowType: "pipeline", instanceId: pipelineInstanceId ?? "" },
    { enabled: !!pipelineInstanceId, refetchInterval: 2000 }
  );

  const addJob = () => {
    setScraperJobs((prev) => [
      ...prev,
      {
        id: `job-${Date.now()}`,
        url: "",
        instanceId: null,
        status: "idle",
      },
    ]);
  };

  const removeJob = (id: string) => {
    setScraperJobs((prev) => prev.filter((job) => job.id !== id));
  };

  const updateJobUrl = (id: string, url: string) => {
    setScraperJobs((prev) =>
      prev.map((job) => (job.id === id ? { ...job, url } : job))
    );
  };

  const startAllJobs = async () => {
    setIsStartingAll(true);
    const jobsToStart = scraperJobs.filter((job) => job.url && job.status === "idle");
    
    // Start all jobs simultaneously
    const results = await Promise.allSettled(
      jobsToStart.map(async (job) => {
        setScraperJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, status: "starting" } : j))
        );
        const result = await scrapeRecipeMutation.mutateAsync({ url: job.url });
        return { jobId: job.id, instanceId: result.instanceId };
      })
    );

    // Update jobs with their instance IDs
    results.forEach((result) => {
      if (result.status === "fulfilled") {
        setScraperJobs((prev) =>
          prev.map((job) =>
            job.id === result.value.jobId
              ? { ...job, instanceId: result.value.instanceId, status: "running" }
              : job
          )
        );
      } else {
        // Find which job failed (we can't easily correlate, so mark all starting jobs as error)
        console.error("Job failed:", result.reason);
      }
    });

    setIsStartingAll(false);
  };

  const idleJobs = scraperJobs.filter((job) => job.url && job.status === "idle");
  const hasIdleJobs = idleJobs.length > 0;

  return (
    <div className="p-4 space-y-6 max-w-2xl mx-auto">
      <div className="flex justify-end">
        <LogoutButton />
      </div>

      <Separator />

      {/* Instructions */}
      <Card>
        <CardHeader>
          <CardTitle>How to Use</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <ol className="list-decimal list-inside space-y-2">
            <li>
              Make sure you&apos;re running in preview mode:{" "}
              <code className="bg-muted px-1 rounded">bun run preview</code>
            </li>
            <li>
              Add the following to your <code className="bg-muted px-1 rounded">.dev.vars</code> file:
              <pre className="mt-1 p-2 bg-muted rounded text-xs">
                CLOUDFLARE_API_TOKEN=your_api_token{"\n"}
                CLOUDFLARE_ACCOUNT_ID=your_account_id
              </pre>
            </li>
            <li>
              Update the worker secrets for production:
              <pre className="mt-1 p-2 bg-muted rounded text-xs">
                wrangler secret put CLOUDFLARE_API_TOKEN{"\n"}
                wrangler secret put CLOUDFLARE_ACCOUNT_ID
              </pre>
            </li>
            <li>Enter an AllRecipes URL and click &quot;Start Scraper Workflow&quot;</li>
            <li>Wait for the scraper to complete and copy the Recipe ID</li>
            <li>
              Paste the Recipe ID and click &quot;Start Pipeline Workflow&quot;
            </li>
            <li>
              The pipeline will extract modifications from reviews and create
              an enhanced recipe
            </li>
          </ol>
        </CardContent>
      </Card>

      <Separator />


      {/* Scraper Workflow */}
      <Card>
        <CardHeader>
          <CardTitle>1. Scraper Workflow</CardTitle>
          <CardDescription>
            Scrape recipe data from AllRecipes URLs using Cloudflare Browser
            Rendering API. Add multiple URLs to run them simultaneously.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Recipe URLs</Label>
            <div className="space-y-2">
              {scraperJobs.map((job) => (
                <ScraperJobRow
                  key={job.id}
                  job={job}
                  onUrlChange={(url) => updateJobUrl(job.id, url)}
                  onRemove={() => removeJob(job.id)}
                  canRemove={scraperJobs.length > 1}
                />
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={addJob}
              disabled={isStartingAll}
            >
              + Add URL
            </Button>
            <Button
              onClick={startAllJobs}
              disabled={isStartingAll || !hasIdleJobs}
            >
              {isStartingAll
                ? "Starting..."
                : `Start All (${idleJobs.length})`}
            </Button>
          </div>

          {scrapeRecipeMutation.isError && (
            <div className="text-red-500 text-sm">
              Error: {scrapeRecipeMutation.error.message}
            </div>
          )}
        </CardContent>
      </Card>

      <Separator />

      {/* Pipeline Workflow */}
      <Card>
        <CardHeader>
          <CardTitle>2. Pipeline Workflow</CardTitle>
          <CardDescription>
            Run the LLM analysis pipeline on a scraped recipe to extract and
            apply modifications
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="recipe-id">Recipe ID</Label>
            <Input
              id="recipe-id"
              value={recipeId}
              onChange={(e) => setRecipeId(e.target.value)}
              placeholder="Enter recipe ID from scraper output"
            />
            <p className="text-xs text-muted-foreground">
              Get the recipe ID from the scraper workflow output above
            </p>
          </div>

          <Button
            onClick={() => runPipelineMutation.mutate({ recipeId })}
            disabled={runPipelineMutation.isPending || !recipeId}
          >
            {runPipelineMutation.isPending
              ? "Starting Pipeline..."
              : "Start Pipeline Workflow"}
          </Button>

          {runPipelineMutation.isError && (
            <div className="text-red-500 text-sm">
              Error: {runPipelineMutation.error.message}
            </div>
          )}

          {pipelineInstanceId && (
            <div className="mt-4 p-4 bg-muted rounded-lg space-y-2">
              <div className="text-sm">
                <strong>Instance ID:</strong>{" "}
                <code className="bg-background px-1 rounded">
                  {pipelineInstanceId}
                </code>
              </div>

              {pipelineStatusQuery.data && (
                <div className="text-sm space-y-1">
                  <div>
                    <strong>Status:</strong>{" "}
                    <span
                      className={
                        pipelineStatusQuery.data.status === "complete"
                          ? "text-green-600"
                          : pipelineStatusQuery.data.status === "running"
                            ? "text-blue-600"
                            : "text-yellow-600"
                      }
                    >
                      {pipelineStatusQuery.data.status}
                    </span>
                  </div>
                  {pipelineStatusQuery.data.output && (
                    <div>
                      <strong>Output:</strong>
                      <pre className="mt-1 p-2 bg-background rounded text-xs overflow-auto max-h-40">
                        {JSON.stringify(
                          pipelineStatusQuery.data.output,
                          null,
                          2
                        )}
                      </pre>
                    </div>
                  )}
                  {pipelineStatusQuery.data.error && (
                    <div className="text-red-500">
                      <strong>Error:</strong>{" "}
                      {JSON.stringify(pipelineStatusQuery.data.error)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
