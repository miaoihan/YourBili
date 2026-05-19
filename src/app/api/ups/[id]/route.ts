import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/http";
import { prisma } from "@/lib/db";
import { normalizeGroupName } from "@/lib/groups";

const updateUpSchema = z.object({
  groupName: z.string().min(1).optional(),
  status: z.enum(["MONITORING", "PAUSED", "ERROR"]).optional(),
  name: z.string().min(1).optional(),
});

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = updateUpSchema.parse(await request.json());
    if (body.groupName) {
      body.groupName = normalizeGroupName(body.groupName);
      await prisma.creatorGroup.upsert({
        where: { name: body.groupName },
        create: { name: body.groupName },
        update: {},
      });
    }
    const creator = await prisma.upCreator.update({
      where: { id },
      data: body,
    });
    return jsonOk(creator);
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await prisma.upCreator.delete({ where: { id } });
    return jsonOk({ deleted: true });
  } catch (error) {
    return jsonError(error);
  }
}
