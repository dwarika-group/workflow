export interface MetricCardProps {
    title: string;
    assigned: number;
    completed: number;
    score: number;
    assignedColor: string;
    completedColor: string;
    missedColor: string;
    index?: number;
}
