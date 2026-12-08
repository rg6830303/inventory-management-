import type { Metadata } from "next";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ItemFields } from "@/components/item-fields";
import { Card, PageHeader } from "@/components/ui";
import { createItem } from "../actions";

export const metadata: Metadata = { title: "New item" };

export default function NewItemPage() {
  return (
    <>
      <PageHeader title="New item" subtitle="Anything you buy, consume, produce or sell" />
      <Card>
        <ActionForm action={createItem}>
          <ItemFields />
          <div className="flex justify-end">
            <SubmitButton>Create item</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
