declare module "success-motivational-quotes" {
  export type MotivationalQuoteRecord = {
    id: string;
    category: string;
    body: string;
    by: string;
  };

  export function getAllQuotes(): MotivationalQuoteRecord[];
  export function getTodaysQuote(): MotivationalQuoteRecord;
  export function getQuoteById(id: string): MotivationalQuoteRecord | undefined;
}
