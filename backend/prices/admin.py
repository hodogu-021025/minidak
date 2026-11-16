from django.contrib import admin

from .models import Event, Hospital, Item, Price, PriceHistory


@admin.register(Hospital)
class HospitalAdmin(admin.ModelAdmin):
    list_display = ['name', 'cl_name', 'sido_name', 'sggu_name', 'homepage']
    list_filter = ['cl_name', 'sido_name']
    search_fields = ['name']


@admin.register(Item)
class ItemAdmin(admin.ModelAdmin):
    list_display = ['name', 'code', 'category', 'doses', 'is_active']


@admin.register(Price)
class PriceAdmin(admin.ModelAdmin):
    list_display = ['hospital', 'item', 'min_price', 'max_price', 'effective_from', 'fetched_at']
    list_filter = ['item']
    list_select_related = ['hospital', 'item']
    search_fields = ['hospital__name']


@admin.register(PriceHistory)
class PriceHistoryAdmin(admin.ModelAdmin):
    list_display = ['hospital', 'item', 'reason', 'min_price', 'max_price', 'effective_from', 'recorded_at']
    list_filter = ['item', 'reason']
    list_select_related = ['hospital', 'item']


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    list_display = ['created_at', 'kind', 'item', 'sggu_cd', 'hospital', 'source', 'experiment_group']
    list_filter = ['kind', 'source', 'experiment_group']
    list_select_related = ['item', 'hospital']
