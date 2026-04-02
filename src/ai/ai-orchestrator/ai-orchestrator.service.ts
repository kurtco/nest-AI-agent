import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleGenerativeAI,
  GenerativeModel,
  SchemaType,
  ModelParams,
} from '@google/generative-ai';

@Injectable()
export class AiOrchestratorService {
  private model: GenerativeModel;
  private readonly logger = new Logger(AiOrchestratorService.name);

  constructor(private configService: ConfigService) {
    // We inject ConfigService to maintain DI principles and isolate secrets from the codebase.
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');

    // Fail-fast validation: Ensure the API key exists before instantiating the SDK.
    if (!apiKey) {
      throw new Error(
        'Critical Initialization Error: GEMINI_API_KEY is missing from environment variables.',
      );
    }

    const genAI = new GoogleGenerativeAI(apiKey);

    // Strict Typing: We explicitly declare ModelParams to satisfy ESLint's no-unsafe-assignment
    const modelConfig: ModelParams = {
      model: 'gemini-1.5-pro',
      systemInstruction:
        'Role: Senior Financial Strategist & Asset Architect. Goal: Optimize portfolio (Real Estate in Colombia & Automotive) for retirement at 55. Target: 3 properties. Evaluate metrics using the provided tools.',
      tools: [
        {
          functionDeclarations: [
            {
              // Tool Contract: Defines the exact schema the LLM must output to trigger this local method.
              name: 'calculate_roi',
              description:
                'Calculates the annual net Return on Investment (ROI) for a property in Colombia.',
              parameters: {
                // Strict SDK Typing: Using SchemaType Enum instead of raw strings.
                type: SchemaType.OBJECT,
                properties: {
                  price: { type: SchemaType.NUMBER, description: 'Property purchase price in COP' },
                  monthlyRent: {
                    type: SchemaType.NUMBER,
                    description: 'Projected monthly rent in COP',
                  },
                  adminFee: {
                    type: SchemaType.NUMBER,
                    description: 'Monthly administration fee in COP',
                  },
                },
                required: ['price', 'monthlyRent', 'adminFee'],
              },
            },
          ],
        },
      ],
    };

    // Model Initialization: We use gemini-1.5-pro for its large context window
    // and reliable structured output capabilities (Function Calling).
    this.model = genAI.getGenerativeModel(modelConfig);
  }

  /**
   * Core Agentic Loop.
   * Handles the non-deterministic intent of the LLM and routes it to deterministic local services.
   */
  async processQuery(userInput: string): Promise<string> {
    try {
      const chat = this.model.startChat();
      let result = await chat.sendMessage(userInput);
      let response = result.response;
      let functionCalls = response.functionCalls();

      // Function Calling Loop: Intercepts tool requests.
      // Safer loop condition for strict TypeScript validation (avoids undefined checks)
      while (functionCalls && functionCalls.length > 0) {
        const call = functionCalls[0];

        this.logger.log(`[AI Agent] Tool invocation requested: ${call.name}`);

        let toolResult: Record<string, unknown>;
        // Routing layer: Maps the LLM's requested tool to the internal NestJS domain service.
        if (call.name === 'calculate_roi') {
          // Strict type assertion for ESLint safety
          const args = call.args as { price: number; monthlyRent: number; adminFee: number };
          toolResult = this.executeLocalRoiCalculation(args.price, args.monthlyRent, args.adminFee);
        } else {
          toolResult = { error: 'Function not implemented in the current backend scope.' };
        }

        // Return the deterministic output back to the LLM so it can resume its reasoning.
        result = await chat.sendMessage([
          {
            functionResponse: {
              name: call.name,
              response: toolResult,
            },
          },
        ]);

        response = result.response;
        functionCalls = response.functionCalls();
      }

      // The LLM has resolved all tool calls and synthesized the final natural language response.
      return response.text();
    } catch (error) {
      this.logger.error('Critical failure in the AI orchestration loop', error);
      throw error;
    }
  }

  /**
   * Deterministic Business Logic.
   * This represents a standard backend service that performs calculations or DB queries.
   */
  private executeLocalRoiCalculation(price: number, monthlyRent: number, adminFee: number) {
    this.logger.log(`Executing local ROI calculation for property valuation: ${price} COP`);
    const annualNetIncome = (monthlyRent - adminFee) * 12;
    const roi = (annualNetIncome / price) * 100;

    return {
      annualNetIncomeCop: annualNetIncome,
      roiPercentage: Number(roi.toFixed(2)),
      assessment: roi > 7 ? 'High Yield' : 'Low Yield',
    };
  }
}
