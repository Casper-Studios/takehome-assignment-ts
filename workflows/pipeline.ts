import {
  WorkflowEntrypoint,
  WorkflowStep,
  type WorkflowEvent,
} from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { eq } from "drizzle-orm";
import { recipe, review, enhancedRecipe } from "../app/db/schema";
import { z } from "zod";
import { ModificationObjectSchema } from "../app/models/recipe";
import type {
  ModificationObject,
  ModificationApplied,
  EnhancementSummary,
  ChangeRecord,
  SourceReview,
} from "../app/models/recipe";
import { buildExtractionPrompt } from "../app/lib/prompts";
import {
  applyModification,
  validateModificationSafety,
} from "../app/lib/recipe-modifier";
import { generateId } from "../app/lib/scraper-utils";

export interface PipelineWorkflowPayload {
  recipeId: string;
  reviewId?: string; // Optional: specific review to process
}

/**
 * PipelineWorkflow - LLM analysis and recipe enhancement
 *
 * This workflow:
 * 1. Loads recipe and reviews from D1
 * 2. Selects a review with modification patterns
 * 3. Extracts structured modification using Cloudflare AI
 * 4. Validates modification safety
 * 5. Applies modification with fuzzy matching
 * 6. Generates enhanced recipe with attribution
 * 7. Saves result to D1
 *
 * Available env bindings:
 * - this.env.DATABASE (D1)
 * - this.env.AI (Cloudflare AI)
 */
export class PipelineWorkflow extends WorkflowEntrypoint<
  Env,
  PipelineWorkflowPayload
> {
  async run(
    event: WorkflowEvent<PipelineWorkflowPayload>,
    step: WorkflowStep
  ) {
    const { recipeId, reviewId } = event.payload;
    console.log("PipelineWorkflow started", { recipeId, reviewId });

    // Step 1: Load recipe and reviews from D1
    const data = await step.do("load-recipe", async () => {
      const db = drizzle(this.env.DATABASE);

      const recipeResult = await db
        .select()
        .from(recipe)
        .where(eq(recipe.id, recipeId))
        .limit(1);

      if (recipeResult.length === 0) {
        throw new Error(`Recipe not found: ${recipeId}`);
      }

      const reviewsResult = await db
        .select()
        .from(review)
        .where(eq(review.recipeId, recipeId), eq(review.hasModification, true));

      return {
        recipe: recipeResult[0],
        reviews: reviewsResult,
      };
    });

    // Step 2: Select a review with modification
    const selectedReview = await step.do("select-review", async () => {
      // If specific review ID provided, use it
      if (reviewId) {
        const found = data.reviews.find((r) => r.id === reviewId);
        if (!found) {
          throw new Error(`Review not found: ${reviewId}`);
        }
        return found;
      }

      // Otherwise select random review with modification
      const modReviews = data.reviews.filter((r) => r.hasModification);
      if (modReviews.length === 0) {
        throw new Error("No reviews with modifications found");
      }

      const randomIndex = Math.floor(Math.random() * modReviews.length);
      return modReviews[randomIndex];
    });

    console.log("Selected review:", selectedReview.text.substring(0, 100));

    // Step 3: Extract modification using Cloudflare AI
    const modification = await step.do(
      "extract-modification",
      {
        retries: { limit: 2, delay: "1 second", backoff: "exponential" },
      },
      async () => {
        const recipeData = {
          title: data.recipe.title,
          ingredients: data.recipe.ingredients || [],
          instructions: data.recipe.instructions || [],
        };

        const prompt = buildExtractionPrompt(selectedReview.text, recipeData);

        const jsonSchema = z.toJSONSchema(ModificationObjectSchema);

        let response;
        try {
          response = await this.env.AI.run("@cf/meta/llama-4-scout-17b-16e-instruct", 
            {
              messages: [{ role: "user", content: prompt }],
              max_tokens: 1000,
              response_format: {
                type: "json_schema",
                json_schema: jsonSchema,
              },
            }
          );
          console.log("AI response:", response);
        } catch (aiError) {
          console.error("AI call failed:", aiError);
          throw new Error(`AI call failed: ${aiError instanceof Error ? aiError.message : String(aiError)}`);
        }

        const responseText =
          typeof response === "string"
            ? response
            : (response as { response?: string }).response || "";

        if (!responseText) {
          throw new Error("Empty response from AI");
        }

        try {
          const parsed = JSON.parse(responseText);
          return ModificationObjectSchema.parse(parsed);
        } catch (parseError) {
          console.error("Failed to parse AI response:", responseText.substring(0, 200));
          throw new Error(`Failed to parse AI response: ${parseError instanceof Error ? parseError.message : String(parseError)}`);
        }
      }
    );

    console.log("Extracted modification:", modification.modification_type);

    // Step 4: Validate modification safety
    const validation = await step.do("validate-modification", async () => {
      return validateModificationSafety(modification, {
        ingredients: data.recipe.ingredients || [],
        instructions: data.recipe.instructions || [],
      });
    });

    if (!validation.isSafe) {
      console.warn("Modification validation failed:", validation.warnings);
      return {
        success: false,
        error: "Modification validation failed",
        warnings: validation.warnings,
      };
    }

    // Step 5: Apply modification with fuzzy matching
    const modificationResult = await step.do("apply-modification", async () => {
      return applyModification(
        {
          ingredients: data.recipe.ingredients || [],
          instructions: data.recipe.instructions || [],
        },
        modification
      );
    });

    // Step 6: Generate enhanced recipe with attribution
    const enhanced = await step.do("generate-enhanced", async () => {
      const sourceReview: SourceReview = {
        text: selectedReview.text,
        reviewer: selectedReview.username || undefined,
        rating: selectedReview.rating || undefined,
      };

      const modificationApplied: ModificationApplied = {
        sourceReview,
        modificationType: modification.modification_type,
        reasoning: modification.reasoning,
        changesMade: modificationResult.changeRecords,
      };

      const changeTypes = [
        ...new Set(modificationResult.changeRecords.map((c) => c.operation)),
      ];

      const enhancementSummary: EnhancementSummary = {
        totalChanges: modificationResult.changeRecords.length,
        changeTypes,
        expectedImpact: modification.reasoning,
      };

      return {
        id: generateId(),
        originalRecipeId: recipeId,
        title: `${data.recipe.title} (Enhanced)`,
        ingredients: modificationResult.modifiedIngredients,
        instructions: modificationResult.modifiedInstructions,
        modificationsApplied: [modificationApplied],
        enhancementSummary,
      };
    });

    // Step 7: Save to D1
    await step.do("save-enhanced", async () => {
      const db = drizzle(this.env.DATABASE);
      const now = new Date();

      await db.insert(enhancedRecipe).values({
        id: enhanced.id,
        originalRecipeId: enhanced.originalRecipeId,
        title: enhanced.title,
        ingredients: enhanced.ingredients,
        instructions: enhanced.instructions,
        modificationsApplied: enhanced.modificationsApplied,
        enhancementSummary: enhanced.enhancementSummary,
        pipelineVersion: "1.0.0",
        createdAt: now,
        updatedAt: now,
      });
    });

    console.log("PipelineWorkflow finished", {
      enhancedRecipeId: enhanced.id,
      changesCount: modificationResult.changeRecords.length,
    });

    return {
      success: true,
      enhancedRecipeId: enhanced.id,
      originalRecipeId: recipeId,
      title: enhanced.title,
      modificationType: modification.modification_type,
      changesCount: modificationResult.changeRecords.length,
      changeTypes: enhanced.enhancementSummary.changeTypes,
    };
  }
}
